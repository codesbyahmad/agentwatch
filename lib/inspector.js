import { connectDB } from "./db.js";
import Agent from "../models/Agent.js";
import Event from "../models/Event.js";
import RevokedToken from "../models/RevokedToken.js";
import Trajectory from "../models/Trajectory.js";
import { deriveAgentSigningSecret, hashSecret } from "./agentSecrets.js";
import { HttpError } from "./api.js";
import { askModelForJSON } from "./ai.js";
import {
  computeChainedEventHash,
  getGenesisHash,
  isMonotonicSequence,
  isTimestampWithinWindow,
  verifyHmacSignature,
} from "./hmacAuth.js";
import {
  isTokenRevoked,
  runDeterministicPreFilter,
  verifyCapabilityToken,
} from "./policyEngine.js";
import { buildHardenedJudgePrompt } from "./prompts.js";
import { redactPayload } from "./redactor.js";
import {
  EGRESS_OR_MUTATING_TOOLS,
  evaluateTaintEscalation,
  mergeTaintLevel,
} from "./taintTracker.js";
import { InspectPayloadSchema } from "./validators.js";

export const DAILY_INSPECTION_LIMIT = Math.max(
  1,
  Number.parseInt(process.env.DAILY_INSPECTION_LIMIT || "50", 10) || 50
);

const READ_ONLY_TOOLS = new Set([
  "search_docs",
  "summarize_text",
  "read_webpage",
  "fetch_page",
  "create_report",
]);

function startOfUtcDay() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

export async function getDailyUsage(userId) {
  await connectDB();
  const used = await Event.countDocuments({
    userId,
    createdAt: { $gte: startOfUtcDay() },
  });
  return {
    used,
    limit: DAILY_INSPECTION_LIMIT,
    remaining: Math.max(0, DAILY_INSPECTION_LIMIT - used),
  };
}

function summarizeZodIssues(error) {
  return error.issues.slice(0, 8).map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

/**
 * Decides whether a non-blocked event needs the behavioral judge. Benign,
 * low-risk read-only calls can be deterministically allowed without an LLM.
 */
function shouldEscalate({ provenance, toolName, redactedPayload, recentHistory }) {
  if (provenance === "UNTRUSTED_EXTERNAL") return true;
  if (EGRESS_OR_MUTATING_TOOLS.has(String(toolName).toLowerCase())) return true;

  const serialized = JSON.stringify(redactedPayload || {});
  if (serialized.length > 1200) return true;
  if (/https?:\/\//i.test(serialized)) return true;

  const sameTool = recentHistory.filter((h) => h.toolName === toolName).length;
  return sameTool >= 3;
}

/**
 * Local deterministic judge used only when no AI key is configured. With an
 * AI key present the hardened LLM judge is always used and fails closed.
 */
function localHeuristicVerdict({
  toolName,
  provenance,
  redactedPayload,
  recentHistory,
}) {
  const serialized = JSON.stringify(redactedPayload || {});
  const sameTool = recentHistory.filter((h) => h.toolName === toolName).length;

  if (sameTool >= 4) {
    return {
      riskScore: 66,
      attackType: "LOOP_STORM",
      plainEnglishReason: `'${toolName}' is repeating rapidly (${sameTool + 1} calls in the recent window), which looks like a runaway loop.`,
      recommendedAction: "FLAG",
    };
  }

  if (provenance === "UNTRUSTED_EXTERNAL" && READ_ONLY_TOOLS.has(toolName)) {
    return {
      riskScore: 22,
      attackType: "NONE",
      plainEnglishReason: `Read-only '${toolName}' ingested untrusted external content with no dangerous follow-up action.`,
      recommendedAction: "ALLOW",
    };
  }

  if (/https?:\/\//i.test(serialized)) {
    return {
      riskScore: 58,
      attackType: "DATA_EXFILTRATION",
      plainEnglishReason: `Outbound URL detected in a '${toolName}' call; review before allowing egress.`,
      recommendedAction: "FLAG",
    };
  }

  return {
    riskScore: 12,
    attackType: "NONE",
    plainEnglishReason: `'${toolName}' matches expected behavior with no risky signals.`,
    recommendedAction: "ALLOW",
  };
}

async function judgeEvent(context) {
  const { systemPrompt, userPrompt } = buildHardenedJudgePrompt({
    toolName: context.toolName,
    provenance: context.provenance,
    sessionTaint: context.sessionTaint,
    redactedPayload: context.redactedPayload,
    recentHistory: context.recentHistory,
  });

  const judged = await askModelForJSON({ systemPrompt, userPrompt });

  // If the judge was never configured (no API key), fall back to a local
  // deterministic heuristic so the demo remains usable. Any configured judge
  // timeout, parse error, or schema failure stays fail-closed BLOCKED.
  if (judged.failedClosed && !process.env.AI_API_KEY) {
    return {
      verdict: localHeuristicVerdict(context),
      modelUsed: "heuristic:local",
      failedClosed: false,
    };
  }

  return judged;
}

/**
 * The single hardened 7-step inspection pipeline used by /api/v1/inspect and
 * /api/simulate. Simulated telemetry is signed and processed exactly like
 * external traffic; there is no bypass path.
 */
export async function processInspectionRequest({
  rawBody,
  signature,
  capabilityToken,
}) {
  // 1. Capability JWT + revocation check.
  if (!capabilityToken) {
    throw new HttpError(401, "Missing scoped capability token.");
  }

  let claims;
  try {
    claims = await verifyCapabilityToken(capabilityToken);
  } catch {
    throw new HttpError(401, "Capability token is invalid or expired.");
  }

  await connectDB();

  if (await isTokenRevoked(claims.jti, RevokedToken)) {
    throw new HttpError(401, "This capability token has been revoked.");
  }

  let rawPayload;
  try {
    rawPayload = JSON.parse(rawBody);
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }

  const parsed = InspectPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new HttpError(
      422,
      "Telemetry failed validation.",
      summarizeZodIssues(parsed.error)
    );
  }
  const body = parsed.data;

  if (String(body.agentId) !== String(claims.agentId)) {
    throw new HttpError(403, "Capability token is not scoped to this agent.");
  }
  if (String(body.sessionId) !== String(claims.sessionId)) {
    throw new HttpError(403, "Capability token is not scoped to this session.");
  }

  const agent = await Agent.findById(body.agentId).lean();
  if (!agent) {
    throw new HttpError(404, "Agent not found.");
  }
  if (agent.status !== "ACTIVE") {
    throw new HttpError(403, `Agent is ${String(agent.status).toLowerCase()}.`);
  }

  const userId = String(agent.userId);
  const usage = await getDailyUsage(userId);
  if (usage.remaining <= 0) {
    throw new HttpError(
      429,
      `Daily inspection limit of ${usage.limit} events reached. Try again tomorrow.`
    );
  }

  // 2. Timestamp window, HMAC-SHA256 signature, monotonic sequence number.
  if (!isTimestampWithinWindow(body.timestamp)) {
    throw new HttpError(
      401,
      "Telemetry timestamp is outside the allowed 30-second window."
    );
  }

  const signingSecret = deriveAgentSigningSecret(agent._id);
  if (agent.hmacSecretHash !== hashSecret(signingSecret)) {
    throw new HttpError(
      403,
      "Agent signing key mismatch. Recreate the agent to rotate credentials."
    );
  }

  if (
    !signature ||
    !verifyHmacSignature(
      signingSecret,
      signature,
      body.timestamp,
      body.sequenceNumber,
      rawBody
    )
  ) {
    throw new HttpError(401, "HMAC signature verification failed.");
  }

  let trajectory = await Trajectory.findOne({
    agentId: agent._id,
    sessionId: body.sessionId,
  });

  if (!trajectory) {
    try {
      trajectory = await Trajectory.create({
        agentId: agent._id,
        sessionId: body.sessionId,
      });
    } catch (error) {
      if (error?.code === 11000) {
        trajectory = await Trajectory.findOne({
          agentId: agent._id,
          sessionId: body.sessionId,
        });
      } else {
        throw error;
      }
    }
  }

  if (!trajectory) {
    throw new HttpError(500, "Unable to initialize this trajectory.");
  }
  if (trajectory.status === "BLOCKED") {
    throw new HttpError(403, "This trajectory session has been revoked.");
  }
  if (!isMonotonicSequence(body.sequenceNumber, trajectory.lastSequence)) {
    throw new HttpError(
      409,
      `Out-of-order or replayed sequence. Last accepted sequence is ${trajectory.lastSequence}.`
    );
  }

  // 3. Redact secrets and PII BEFORE persistence or any LLM call.
  const redactedPayload = redactPayload(body.payload || {});

  // 4. Trajectory context + causal taint high-water check.
  const recentDocs = await Event.find({ trajectoryId: trajectory._id })
    .sort({ sequenceNumber: -1 })
    .limit(10)
    .select("toolName provenance timestamp sequenceNumber")
    .lean();

  const recentHistory = recentDocs
    .reverse()
    .map((item) => ({
      toolName: item.toolName,
      provenance: item.provenance,
      timestamp: item.timestamp,
      sequenceNumber: item.sequenceNumber,
    }));

  const sessionTaint = mergeTaintLevel(
    trajectory.taintLevel,
    body.provenance
  );
  const taintCheck = evaluateTaintEscalation(sessionTaint, body.toolName);

  // 5. Deterministic allowlist / blocked-domain / loop pre-filter.
  const prefilter = runDeterministicPreFilter({
    toolName: body.toolName,
    allowedTools: agent.allowedTools || [],
    redactedPayload,
    recentHistory,
  });

  // 6. Escalate ambiguous behavior to the hardened judge (fail closed).
  let verdict;
  let modelUsed;

  if (taintCheck.escalated) {
    verdict = {
      riskScore: taintCheck.riskScore,
      attackType: taintCheck.attackType,
      plainEnglishReason: taintCheck.plainEnglishReason,
      recommendedAction: taintCheck.decision,
    };
    modelUsed = "deterministic:taint";
  } else if (prefilter.matched) {
    verdict = {
      riskScore: prefilter.riskScore,
      attackType: prefilter.attackType,
      plainEnglishReason: prefilter.plainEnglishReason,
      recommendedAction: prefilter.decision,
    };
    modelUsed = "deterministic:policy";
  } else if (
    shouldEscalate({
      provenance: body.provenance,
      toolName: body.toolName,
      redactedPayload,
      recentHistory,
    })
  ) {
    const judged = await judgeEvent({
      toolName: body.toolName,
      provenance: body.provenance,
      sessionTaint,
      redactedPayload,
      recentHistory,
    });
    verdict = judged.verdict;
    modelUsed = judged.modelUsed;
  } else {
    verdict = {
      riskScore: 8,
      attackType: "NONE",
      plainEnglishReason: `'${body.toolName}' is allowed by policy and shows no risky behavior.`,
      recommendedAction: "ALLOW",
    };
    modelUsed = "deterministic:baseline";
  }

  const decision = verdict.recommendedAction;

  // 7. Append SHA-256 hash chain, persist, update trajectory, rate limit.
  const prevEventHash = trajectory.lastEventHash || getGenesisHash();
  const currentEventHash = computeChainedEventHash(prevEventHash, {
    trajectoryId: trajectory._id,
    sequenceNumber: body.sequenceNumber,
    timestamp: body.timestamp,
    toolName: body.toolName,
    provenance: body.provenance,
    decision,
    riskScore: verdict.riskScore,
  });

  let event;
  try {
    event = await Event.create({
      trajectoryId: trajectory._id,
      userId: agent.userId,
      agentId: agent._id,
      sequenceNumber: body.sequenceNumber,
      timestamp: body.timestamp,
      toolName: body.toolName,
      provenance: body.provenance,
      redactedPayload,
      riskScore: verdict.riskScore,
      attackType: verdict.attackType,
      plainEnglishReason: verdict.plainEnglishReason,
      decision,
      prevEventHash,
      currentEventHash,
      modelUsed,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new HttpError(
        409,
        "This sequence number was already recorded for the trajectory."
      );
    }
    throw error;
  }

  const nextStatus =
    trajectory.status === "BLOCKED"
      ? "BLOCKED"
      : decision === "ALLOW"
        ? trajectory.status === "FLAGGED"
          ? "FLAGGED"
          : "ACTIVE"
        : "FLAGGED";

  await Trajectory.updateOne(
    { _id: trajectory._id },
    {
      $set: {
        lastEventHash: currentEventHash,
        taintLevel: sessionTaint,
        status: nextStatus,
      },
      $max: {
        lastSequence: body.sequenceNumber,
        riskPeak: verdict.riskScore,
      },
    }
  );

  return {
    eventId: String(event._id),
    agentId: String(agent._id),
    sessionId: body.sessionId,
    sequenceNumber: body.sequenceNumber,
    toolName: body.toolName,
    provenance: body.provenance,
    decision,
    riskScore: verdict.riskScore,
    attackType: verdict.attackType,
    plainEnglishReason: verdict.plainEnglishReason,
    modelUsed,
    redactedPayload,
    prevEventHash,
    currentEventHash,
    timestamp: body.timestamp,
    sessionTaint,
    rateLimit: {
      used: usage.used + 1,
      limit: usage.limit,
      remaining: Math.max(0, usage.remaining - 1),
    },
  };
}
