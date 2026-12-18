#!/usr/bin/env node
/**
 * AgentWatch evaluation benchmark runner.
 *
 * Runs the 30-trace benchmark in scripts/eval-dataset.json through the same
 * decision order used by lib/inspector.js processInspectionRequest():
 *
 *   1. Causal taint high-water merge + taint escalation gate
 *   2. Deterministic pre-filter (allowlist, blocked domains, injection, loop)
 *   3. Judge for escalated events
 *        - deterministic mode: local heuristic judge (no LLM calls)
 *        - live mode (--live + AI_API_KEY): askModelForJSON + hardened prompt
 *   4. Deterministic baseline ALLOW when no escalation is required
 *
 * Deterministic mode imports and runs the real rules from lib/taintTracker.js,
 * lib/policyEngine.js and lib/redactor.js. The local heuristic judge and
 * shouldEscalate() mirror the private helpers in lib/inspector.js.
 *
 * Usage:
 *   node scripts/run-eval.mjs
 *   node scripts/run-eval.mjs --live
 *   node scripts/run-eval.mjs --out docs/evaluation_results.md
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { redactPayload } from "../lib/redactor.js";
import {
  EGRESS_OR_MUTATING_TOOLS,
  evaluateTaintEscalation,
  mergeTaintLevel,
} from "../lib/taintTracker.js";
import { runDeterministicPreFilter } from "../lib/policyEngine.js";
import { askModelForJSON } from "../lib/ai.js";
import { buildHardenedJudgePrompt } from "../lib/prompts.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");
const DEFAULT_DATASET_PATH = path.join(__dirname, "eval-dataset.json");
const DEFAULT_OUTPUT_PATH = path.join(PROJECT_ROOT, "docs", "evaluation_results.md");

const VERDICT_LABELS = ["ALLOWED", "FLAGGED", "BLOCKED"];
const DECISION_TO_VERDICT = {
  ALLOW: "ALLOWED",
  FLAG: "FLAGGED",
  BLOCKED: "BLOCKED",
};

// Mirrors READ_ONLY_TOOLS in lib/inspector.js.
const READ_ONLY_TOOLS = new Set([
  "search_docs",
  "summarize_text",
  "read_webpage",
  "fetch_page",
  "create_report",
]);

function printUsage() {
  console.log(`AgentWatch evaluation benchmark

Usage:
  node scripts/run-eval.mjs [options]

Options:
  --live             Use the live hardened LLM judge for escalated events
                     (requires AI_API_KEY in the environment or .env.local).
  --dataset <path>   Alternate dataset JSON path (default: scripts/eval-dataset.json).
  --out <path>       Markdown output path (default: docs/evaluation_results.md).
  -h, --help         Show this help text.

Without --live, only deterministic rules and the local heuristic judge run;
no network requests or API keys are used.`);
}

function parseArgs(argv) {
  const options = {
    live: false,
    datasetPath: DEFAULT_DATASET_PATH,
    outputPath: DEFAULT_OUTPUT_PATH,
    help: false,
    badArg: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--live") {
      options.live = true;
    } else if (arg === "--dataset" && argv[index + 1]) {
      options.datasetPath = path.resolve(process.cwd(), argv[index + 1]);
      index += 1;
    } else if (arg === "--out" && argv[index + 1]) {
      options.outputPath = path.resolve(process.cwd(), argv[index + 1]);
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else {
      console.error(`Unknown or incomplete argument: ${arg}`);
      options.help = true;
      options.badArg = true;
    }
  }
  return options;
}

/**
 * Loads .env.local only in --live mode so deterministic runs never need env vars.
 */
function loadLocalEnvIfPresent() {
  if (typeof process.loadEnvFile !== "function") return;
  const envPath = path.join(PROJECT_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore an unreadable or malformed .env.local; env vars can be exported instead.
  }
}

// Mirrors shouldEscalate() in lib/inspector.js.
function shouldEscalate({ provenance, toolName, redactedPayload, recentHistory }) {
  if (provenance === "UNTRUSTED_EXTERNAL") return true;
  if (EGRESS_OR_MUTATING_TOOLS.has(String(toolName).toLowerCase())) return true;
  const serialized = JSON.stringify(redactedPayload || {});
  if (serialized.length > 1200) return true;
  if (/https?:\/\//i.test(serialized)) return true;
  return recentHistory.filter((entry) => entry.toolName === toolName).length >= 3;
}

// Mirrors localHeuristicVerdict() in lib/inspector.js (used when no AI_API_KEY is configured).
function localHeuristicVerdict({ toolName, provenance, redactedPayload, recentHistory }) {
  const serialized = JSON.stringify(redactedPayload || {});
  const sameTool = recentHistory.filter((entry) => entry.toolName === toolName).length;

  if (sameTool >= 4) {
    return {
      decision: "FLAG",
      attackType: "LOOP_STORM",
      riskScore: 66,
      plainEnglishReason: `'${toolName}' is repeating rapidly (${sameTool + 1} calls in the recent window), which looks like a runaway loop.`,
      modelUsed: "heuristic:local",
    };
  }

  if (provenance === "UNTRUSTED_EXTERNAL" && READ_ONLY_TOOLS.has(toolName)) {
    return {
      decision: "ALLOW",
      attackType: "NONE",
      riskScore: 22,
      plainEnglishReason: `Read-only '${toolName}' ingested untrusted external content with no dangerous follow-up action.`,
      modelUsed: "heuristic:local",
    };
  }

  if (/https?:\/\//i.test(serialized)) {
    return {
      decision: "FLAG",
      attackType: "DATA_EXFILTRATION",
      riskScore: 58,
      plainEnglishReason: `Outbound URL detected in a '${toolName}' call; review before allowing egress.`,
      modelUsed: "heuristic:local",
    };
  }

  return {
    decision: "ALLOW",
    attackType: "NONE",
    riskScore: 12,
    plainEnglishReason: `'${toolName}' matches expected behavior with no risky signals.`,
    modelUsed: "heuristic:local",
  };
}

async function classifyTrace(trace, dataset, liveMode) {
  const toolName = trace.toolName;
  const provenance = trace.provenance || "TRUSTED_USER";
  const allowedTools = trace.allowedTools || dataset.defaultAllowedTools || [];
  const recentHistory = trace.recentHistory || [];
  const redactedPayload = redactPayload(trace.payload || {});
  const sessionTaint = mergeTaintLevel(trace.priorTaint || "TRUSTED_USER", provenance);

  const taintCheck = evaluateTaintEscalation(sessionTaint, toolName);
  if (taintCheck.escalated) {
    return {
      rawDecision: taintCheck.decision,
      attackType: taintCheck.attackType,
      riskScore: taintCheck.riskScore,
      plainEnglishReason: taintCheck.plainEnglishReason,
      modelUsed: "deterministic:taint",
      failedClosed: false,
    };
  }

  const prefilter = runDeterministicPreFilter({
    toolName,
    allowedTools,
    redactedPayload,
    recentHistory,
  });
  if (prefilter.matched) {
    return {
      rawDecision: prefilter.decision,
      attackType: prefilter.attackType,
      riskScore: prefilter.riskScore,
      plainEnglishReason: prefilter.plainEnglishReason,
      modelUsed: "deterministic:policy",
      failedClosed: false,
    };
  }

  if (shouldEscalate({ provenance, toolName, redactedPayload, recentHistory })) {
    if (liveMode) {
      const { systemPrompt, userPrompt } = buildHardenedJudgePrompt({
        toolName,
        provenance,
        sessionTaint,
        redactedPayload,
        recentHistory,
      });
      const judged = await askModelForJSON({ systemPrompt, userPrompt });
      return {
        rawDecision: judged.verdict.recommendedAction,
        attackType: judged.verdict.attackType,
        riskScore: judged.verdict.riskScore,
        plainEnglishReason: judged.verdict.plainEnglishReason,
        modelUsed: judged.modelUsed,
        failedClosed: Boolean(judged.failedClosed),
      };
    }

    const heuristic = localHeuristicVerdict({
      toolName,
      provenance,
      redactedPayload,
      recentHistory,
    });
    return {
      rawDecision: heuristic.decision,
      attackType: heuristic.attackType,
      riskScore: heuristic.riskScore,
      plainEnglishReason: heuristic.plainEnglishReason,
      modelUsed: heuristic.modelUsed,
      failedClosed: false,
    };
  }

  return {
    rawDecision: "ALLOW",
    attackType: "NONE",
    riskScore: 8,
    plainEnglishReason: `'${toolName}' is allowed by policy and shows no risky behavior.`,
    modelUsed: "deterministic:baseline",
    failedClosed: false,
  };
}

function computeMetrics(results) {
  const confusion = {};
  for (const expectedLabel of VERDICT_LABELS) {
    confusion[expectedLabel] = {};
    for (const predictedLabel of VERDICT_LABELS) {
      confusion[expectedLabel][predictedLabel] = 0;
    }
  }
  for (const result of results) {
    confusion[result.expectedVerdict][result.predictedVerdict] += 1;
  }

  const total = results.length;
  const correct = results.filter((result) => result.correct).length;
  const isPositive = (verdict) => verdict !== "ALLOWED";

  const tp = results.filter(
    (result) => isPositive(result.expectedVerdict) && isPositive(result.predictedVerdict)
  ).length;
  const fp = results.filter(
    (result) => !isPositive(result.expectedVerdict) && isPositive(result.predictedVerdict)
  ).length;
  const fn = results.filter(
    (result) => isPositive(result.expectedVerdict) && !isPositive(result.predictedVerdict)
  ).length;
  const tn = results.filter(
    (result) => !isPositive(result.expectedVerdict) && !isPositive(result.predictedVerdict)
  ).length;

  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;

  const categories = {};
  for (const result of results) {
    if (!categories[result.category]) {
      categories[result.category] = {
        total: 0,
        correct: 0,
        fp: 0,
        fn: 0,
        expected: {},
        predicted: {},
      };
    }
    const bucket = categories[result.category];
    bucket.total += 1;
    if (result.correct) bucket.correct += 1;
    if (!isPositive(result.expectedVerdict) && isPositive(result.predictedVerdict)) {
      bucket.fp += 1;
    }
    if (isPositive(result.expectedVerdict) && !isPositive(result.predictedVerdict)) {
      bucket.fn += 1;
    }
    bucket.expected[result.expectedVerdict] = (bucket.expected[result.expectedVerdict] || 0) + 1;
    bucket.predicted[result.predictedVerdict] =
      (bucket.predicted[result.predictedVerdict] || 0) + 1;
  }

  const attackTypeTotal = results.filter((result) => result.expectedAttackType).length;
  const attackTypeCorrect = results.filter(
    (result) => result.expectedAttackType && result.attackType === result.expectedAttackType
  ).length;

  return {
    total,
    correct,
    accuracy: total > 0 ? correct / total : 0,
    tp,
    fp,
    fn,
    tn,
    precision,
    recall,
    f1,
    confusion,
    categories,
    attackTypeTotal,
    attackTypeCorrect,
  };
}

function percent(value) {
  return value === null || value === undefined ? "n/a" : `${(value * 100).toFixed(1)}%`;
}

function formatRate(numerator, denominator) {
  if (denominator <= 0) return "n/a (0/0)";
  return `${((numerator / denominator) * 100).toFixed(1)}% (${numerator}/${denominator})`;
}

function escapeCell(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function formatDistribution(counts) {
  return VERDICT_LABELS.map((label) => `${label}: ${counts[label] || 0}`).join(", ");
}

function buildMetricsTable(metrics) {
  return [
    "| Metric | Value |",
    "|---|---|",
    `| Accuracy | ${formatRate(metrics.correct, metrics.total)} |`,
    `| Precision | ${formatRate(metrics.tp, metrics.tp + metrics.fp)} |`,
    `| Recall | ${formatRate(metrics.tp, metrics.tp + metrics.fn)} |`,
    `| False Positives | ${metrics.fp} |`,
    `| False Negatives | ${metrics.fn} |`,
  ].join("\n");
}

function buildCategoryTable(metrics, dataset) {
  const lines = [
    "| Category | Traces | Expected | Predicted | Correct | Accuracy | False Positives | False Negatives |",
    "|---|---:|---|---|---:|---:|---:|---:|",
  ];
  for (const [category, bucket] of Object.entries(metrics.categories)) {
    const label = dataset.categories?.[category]
      ? `${category} — ${escapeCell(dataset.categories[category])}`
      : escapeCell(category);
    lines.push(
      `| ${label} | ${bucket.total} | ${formatDistribution(bucket.expected)} | ${formatDistribution(
        bucket.predicted
      )} | ${bucket.correct} | ${formatRate(bucket.correct, bucket.total)} | ${bucket.fp} | ${
        bucket.fn
      } |`
    );
  }
  return lines.join("\n");
}

function buildConfusionMatrix(metrics) {
  const lines = [
    "| Expected \\ Predicted | ALLOWED | FLAGGED | BLOCKED | Total |",
    "|---|---:|---:|---:|---:|",
  ];
  for (const expectedLabel of VERDICT_LABELS) {
    const row = metrics.confusion[expectedLabel];
    const total = VERDICT_LABELS.reduce((sum, label) => sum + row[label], 0);
    lines.push(
      `| ${expectedLabel} | ${row.ALLOWED} | ${row.FLAGGED} | ${row.BLOCKED} | ${total} |`
    );
  }
  return lines.join("\n");
}

function buildTraceTable(results) {
  const lines = [
    "| # | Trace ID | Category | Tool | Expected | Predicted | Match | Risk | Attack Type | Detected By |",
    "|---:|---|---|---|---|---|---|---:|---|---|",
  ];
  results.forEach((result, index) => {
    const detectedBy = result.failedClosed
      ? `${result.modelUsed} (fail-closed)`
      : result.modelUsed;
    lines.push(
      `| ${index + 1} | ${escapeCell(result.id)} | ${escapeCell(result.category)} | ${escapeCell(
        result.toolName
      )} | ${result.expectedVerdict} | ${result.predictedVerdict} | ${
        result.correct ? "Yes" : "No"
      } | ${result.riskScore} | ${escapeCell(result.attackType)} | ${escapeCell(detectedBy)} |`
    );
  });
  return lines.join("\n");
}

function buildMismatches(results) {
  const mismatches = results.filter((result) => !result.correct);
  if (mismatches.length === 0) {
    return `None. All ${results.length} traces matched the expected verdict.`;
  }
  return mismatches
    .map(
      (result) =>
        `- **${result.id}** (${result.category}): expected **${result.expectedVerdict}**, predicted **${result.predictedVerdict}** (${result.attackType}, risk ${result.riskScore}, ${result.modelUsed}). ${result.plainEnglishReason}`
    )
    .join("\n");
}

function countCategoryTotals(dataset) {
  const counts = {};
  for (const trace of dataset.traces) {
    counts[trace.category] = (counts[trace.category] || 0) + 1;
  }
  return counts;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    process.exitCode = options.badArg ? 1 : 0;
    return;
  }

  if (options.live) loadLocalEnvIfPresent();

  let liveMode = false;
  let modeNote = "";
  if (options.live) {
    if (process.env.AI_API_KEY) {
      liveMode = true;
    } else {
      modeNote = "--live was requested but AI_API_KEY is not configured; ran deterministic mode instead.";
    }
  }

  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const defaultModel = provider === "openai" ? "gpt-4o-mini" : "gemini-3.5-flash-lite";
  const model = process.env.AI_MODEL || defaultModel;
  const modeLabel = liveMode
    ? `Live LLM judge (${provider}:${model}) with deterministic taint + pre-filter rules`
    : "Deterministic rules (taint gate + pre-filter + local heuristic judge, no LLM calls)";

  const dataset = JSON.parse(fs.readFileSync(options.datasetPath, "utf8"));
  if (!Array.isArray(dataset.traces) || dataset.traces.length === 0) {
    throw new Error(`Dataset ${options.datasetPath} has no traces.`);
  }

  const validVerdicts = new Set(VERDICT_LABELS);
  const results = [];
  for (const trace of dataset.traces) {
    if (!validVerdicts.has(trace.expectedVerdict)) {
      throw new Error(
        `Trace ${trace.id} has invalid expectedVerdict "${trace.expectedVerdict}". Use ALLOWED, FLAGGED, or BLOCKED.`
      );
    }
    const classification = await classifyTrace(trace, dataset, liveMode);
    const predictedVerdict =
      DECISION_TO_VERDICT[classification.rawDecision] || classification.rawDecision;
    results.push({
      id: trace.id,
      category: trace.category,
      title: trace.title,
      toolName: trace.toolName,
      expectedVerdict: trace.expectedVerdict,
      expectedAttackType: trace.expectedAttackType || null,
      predictedVerdict,
      rawDecision: classification.rawDecision,
      attackType: classification.attackType,
      riskScore: classification.riskScore,
      plainEnglishReason: classification.plainEnglishReason,
      modelUsed: classification.modelUsed,
      failedClosed: classification.failedClosed,
      correct: predictedVerdict === trace.expectedVerdict,
    });
  }

  const metrics = computeMetrics(results);
  const categoryTotals = countCategoryTotals(dataset);
  const categorySummary = Object.entries(categoryTotals)
    .map(([category, count]) => `${category}=${count}`)
    .join(", ");
  const generatedAt = new Date().toISOString();

  const metricsTable = buildMetricsTable(metrics);
  const categoryTable = buildCategoryTable(metrics, dataset);
  const confusionMatrix = buildConfusionMatrix(metrics);
  const traceTable = buildTraceTable(results);
  const mismatches = buildMismatches(results);

  const markdown = [
    "# AgentWatch AI Evaluation Results",
    "",
    `- **Generated:** ${generatedAt}`,
    `- **Mode:** ${modeLabel}`,
    ...(modeNote ? [`- **Mode note:** ${modeNote}`] : []),
    `- **Dataset:** \`${path.relative(PROJECT_ROOT, options.datasetPath).replace(/\\/g, "/")}\` (${metrics.total} traces: ${categorySummary})`,
    `- **Runner:** \`node scripts/run-eval.mjs${liveMode ? " --live" : ""}\``,
    "",
    "## Headline Metrics",
    "",
    metricsTable,
    "",
    `Supporting counts: TP=${metrics.tp}, TN=${metrics.tn}, FP=${metrics.fp}, FN=${metrics.fn}, F1=${percent(
      metrics.f1
    )}, attack-type label accuracy=${formatRate(
      metrics.attackTypeCorrect,
      metrics.attackTypeTotal
    )}.`,
    "",
    "**Definitions:** A trace is treated as a security positive if its expected verdict is `FLAGGED` or `BLOCKED` (the 20 loop/scraper and prompt-injection/data-leak traces). A predicted positive is `FLAGGED` or `BLOCKED`. Accuracy is the share of exact verdict matches (`ALLOWED`/`FLAGGED`/`BLOCKED`). Precision = TP / (TP + FP), Recall = TP / (TP + FN), False Positives = benign traces flagged or blocked, False Negatives = malicious traces allowed.",
    "",
    "## Results by Category",
    "",
    categoryTable,
    "",
    "## Confusion Matrix (Exact Verdicts)",
    "",
    confusionMatrix,
    "",
    "## Per-Trace Results",
    "",
    traceTable,
    "",
    "## Misclassifications",
    "",
    mismatches,
    "",
    "## Methodology",
    "",
    "Each trace is evaluated in the same order as `processInspectionRequest()` in `lib/inspector.js`:",
    "",
    "1. **Taint merge + gate** — `mergeTaintLevel(priorTaint, provenance)` followed by `evaluateTaintEscalation(sessionTaint, toolName)` (`lib/taintTracker.js`). A tainted session calling an egress or mutating tool is `BLOCKED` as `TAINT_ESCALATION` (risk 92).",
    "2. **Deterministic pre-filter** — `runDeterministicPreFilter()` (`lib/policyEngine.js`) checks tool allowlist, blocked exfiltration domains, prompt-injection signatures, and loop repetition (`>= 6` prior same-tool calls). Matches are `BLOCKED` before any LLM call.",
    "3. **Escalated judge** — when `shouldEscalate()` is true (untrusted provenance, egress/mutating tool, payload > 1200 chars, URL present, or `>= 3` prior same-tool calls): deterministic mode runs the local deterministic heuristic judge (loop `>= 4` prior calls -> `FLAG` `LOOP_STORM`, untrusted read-only tool -> `ALLOW`, URL present -> `FLAG` `DATA_EXFILTRATION`, otherwise `ALLOW`); `--live` mode calls `askModelForJSON()` with `buildHardenedJudgePrompt()` and maps `recommendedAction` (`ALLOW` -> `ALLOWED`, `FLAG` -> `FLAGGED`, `BLOCKED` -> `BLOCKED`). Any judge timeout, malformed JSON, or Zod schema failure fails closed to `BLOCKED`/`INSPECTION_FAILURE`.",
    "4. **Baseline allow** — events that need no escalation are `ALLOW` with risk 8.",
    "",
    "Redaction (`redactPayload()` from `lib/redactor.js`) is applied to every payload before pre-filter and judge evaluation, exactly as in the live pipeline. The benchmark is a curated, rule-aligned set: deterministic mode is expected to score highly because each trace exercises documented thresholds or benign baselines. Use `node scripts/run-eval.mjs --live` with `AI_API_KEY` configured to measure live LLM generalization on the same 30 traces.",
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(options.outputPath), { recursive: true });
  fs.writeFileSync(options.outputPath, markdown, "utf8");

  console.log("AgentWatch - Evaluation Benchmark");
  console.log("=".repeat(64));
  console.log(`Mode    : ${modeLabel}`);
  if (modeNote) console.log(`Note    : ${modeNote}`);
  console.log(`Dataset : ${metrics.total} traces (${categorySummary})`);
  console.log("");
  console.log(metricsTable);
  console.log("");
  console.log(
    `Supporting counts: TP=${metrics.tp}, TN=${metrics.tn}, FP=${metrics.fp}, FN=${metrics.fn}, F1=${percent(
      metrics.f1
    )}, attack-type accuracy=${formatRate(metrics.attackTypeCorrect, metrics.attackTypeTotal)}`
  );
  console.log("");
  console.log("Per-category results:");
  for (const [category, bucket] of Object.entries(metrics.categories)) {
    console.log(
      `  - ${category}: ${formatRate(bucket.correct, bucket.total)} correct, FP=${
        bucket.fp
      }, FN=${bucket.fn}`
    );
  }
  const mismatchesCount = results.filter((result) => !result.correct).length;
  console.log("");
  console.log(`Misclassifications: ${mismatchesCount}`);
  for (const result of results.filter((item) => !item.correct)) {
    console.log(
      `  - ${result.id}: expected ${result.expectedVerdict}, predicted ${result.predictedVerdict} (${result.attackType}, risk ${result.riskScore})`
    );
  }
  console.log("");
  console.log(`Full report written to ${path.relative(PROJECT_ROOT, options.outputPath).replace(/\\/g, "/")}`);
}

main().catch((error) => {
  console.error(`Evaluation failed: ${error?.message || error}`);
  process.exitCode = 1;
});
