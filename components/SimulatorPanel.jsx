"use client";

import { useState } from "react";
import {
  Activity,
  Bug,
  ChevronDown,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SIMULATION_SCENARIOS } from "@/lib/constants.js";
import ErrorBanner from "./ErrorBanner";
import { DecisionBadge, RiskBadge } from "./Badges";
import { eventHeadline, prettyJson } from "./format";

const SCENARIO_ICONS = {
  normal_task: Activity,
  scraper_loop: RefreshCw,
  indirect_injection_leak: Bug,
};

const SCENARIO_TONES = {
  normal_task: { backgroundColor: "var(--ok-soft)", color: "var(--ok)" },
  scraper_loop: { backgroundColor: "var(--warn-soft)", color: "var(--warn)" },
  indirect_injection_leak: {
    backgroundColor: "var(--danger-soft)",
    color: "var(--danger)",
  },
};

export default function SimulatorPanel({ onComplete }) {
  const [running, setRunning] = useState(null);
  const [error, setError] = useState("");
  const [batches, setBatches] = useState([]);

  async function requestScenario(scenario) {
    const response = await fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "Simulation failed. Please try again.");
    }
    return data;
  }

  async function runOne(scenario) {
    setError("");
    setRunning(scenario);
    try {
      const data = await requestScenario(scenario);
      setBatches([data]);
      if (onComplete) await onComplete();
    } catch (err) {
      setError(err?.message || "Simulation failed. Please try again.");
    } finally {
      setRunning(null);
    }
  }

  async function runAll() {
    setError("");
    setRunning("all");
    setBatches([]);
    const collected = [];
    try {
      for (const scenario of SIMULATION_SCENARIOS) {
        const data = await requestScenario(scenario.id);
        collected.push(data);
        setBatches([...collected]);
      }
      if (onComplete) await onComplete();
    } catch (err) {
      setError(err?.message || "Simulation failed. Please try again.");
      if (onComplete && collected.length > 0) await onComplete();
    } finally {
      setRunning(null);
    }
  }

  const busy = running !== null;

  return (
    <section className="aw-card aw-card-raised overflow-hidden">
      <div
        className="flex flex-col gap-4 border-b p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6"
        style={{ borderColor: "var(--line)" }}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="aw-eyebrow">
              <Sparkles size={13} />
              Try it live
            </span>
            <span className="aw-badge aw-badge-info">Same 7-step pipeline</span>
          </div>
          <h2 className="mt-2 text-xl font-bold">
            Watch AgentWatch stop real attack patterns.
          </h2>
          <p
            className="mt-1.5 max-w-2xl text-sm leading-relaxed"
            style={{ color: "var(--muted)" }}
          >
            Each button sends signed test requests through the exact same firewall
            as your production agents. Pick one scenario or run all three.
          </p>
        </div>

        <button
          type="button"
          onClick={runAll}
          disabled={busy}
          className="aw-btn aw-btn-primary shrink-0 self-start"
        >
          {running === "all" ? (
            <Loader2 size={16} className="aw-spin" />
          ) : (
            <Play size={15} />
          )}
          {running === "all" ? "Running all three…" : "Run all three"}
        </button>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        {error && (
          <ErrorBanner
            message={error}
            onDismiss={() => setError("")}
            onRetry={running ? undefined : () => runAll()}
          />
        )}

        <div className="grid gap-3 md:grid-cols-3">
          {SIMULATION_SCENARIOS.map((scenario) => {
            const Icon = SCENARIO_ICONS[scenario.id] || Activity;
            const tone = SCENARIO_TONES[scenario.id] || SCENARIO_TONES.normal_task;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => runOne(scenario.id)}
                disabled={busy}
                className="aw-card-soft group flex items-start gap-3 p-4 text-left transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                style={{ backgroundColor: "var(--surface-2)" }}
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={tone}
                >
                  {running === scenario.id ? (
                    <Loader2 size={18} className="aw-spin" />
                  ) : (
                    <Icon size={18} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{scenario.label}</span>
                  <span
                    className="mt-1 block text-xs leading-relaxed"
                    style={{ color: "var(--muted)" }}
                  >
                    {scenario.description}
                  </span>
                  <span
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    {running === scenario.id
                      ? "Running…"
                      : running === "all"
                        ? "Running demo…"
                        : "Run demo"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {batches.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="text-xs font-bold uppercase tracking-[0.09em]"
                style={{ color: "var(--muted)" }}
              >
                Results
              </p>
              <span className="text-[0.7rem]" style={{ color: "var(--muted)" }}>
                Open any row for the redacted payload and hash details
              </span>
            </div>

            {batches.map((batch) => (
              <div key={batch.sessionId} className="aw-card-soft aw-fade-up overflow-hidden">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
                  style={{
                    borderColor: "var(--line)",
                    backgroundColor: "var(--surface-2)",
                  }}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{batch.label}</p>
                    <p
                      className="truncate text-[0.7rem]"
                      style={{ color: "var(--muted)" }}
                    >
                      {batch.agent?.name} ·{" "}
                      <span className="aw-mono">{batch.sessionId}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="aw-badge aw-badge-allow">
                      {batch.summary.allowed} allowed
                    </span>
                    <span className="aw-badge aw-badge-flag">
                      {batch.summary.flagged} flagged
                    </span>
                    <span className="aw-badge aw-badge-blocked">
                      {batch.summary.blocked} blocked
                    </span>
                    <span className="aw-badge aw-badge-neutral">
                      peak risk {batch.summary.maxRisk}
                    </span>
                  </div>
                </div>

                <ol>
                  {batch.events.map((item, index) => (
                    <li
                      key={item.eventId}
                      className="px-4 py-3.5"
                      style={{
                        borderTop: index === 0 ? "none" : "1px solid var(--line)",
                      }}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.68rem] font-bold"
                            style={{
                              backgroundColor: "var(--surface-3)",
                              color: "var(--muted)",
                            }}
                          >
                            {item.sequenceNumber}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold">
                                {item.toolName} · {eventHeadline(item)}
                              </span>
                              <DecisionBadge decision={item.decision} />
                            </div>
                            <p
                              className="mt-1 text-xs leading-relaxed"
                              style={{ color: "var(--ink-soft)" }}
                            >
                              {item.plainEnglishReason}
                            </p>
                          </div>
                        </div>
                        <RiskBadge
                          score={item.riskScore}
                          className="shrink-0 self-start"
                        />
                      </div>

                      <details className="group mt-2 sm:ml-9">
                        <summary
                          className="inline-flex cursor-pointer list-none items-center gap-1 text-[0.7rem] font-semibold"
                          style={{ color: "var(--muted)" }}
                        >
                          <ChevronDown
                            size={13}
                            className="transition-transform group-open:rotate-180"
                          />
                          Technical details — redacted payload &amp; hash
                        </summary>
                        <div className="mt-2 grid gap-2 lg:grid-cols-2">
                          <div>
                            <p
                              className="text-[0.62rem] font-bold uppercase tracking-[0.09em]"
                              style={{ color: "var(--muted)" }}
                            >
                              Redacted payload
                            </p>
                            <pre className="aw-code mt-1 max-h-44 overflow-auto text-[0.68rem]">
                              {prettyJson(item.redactedPayload)}
                            </pre>
                          </div>
                          <div>
                            <p
                              className="text-[0.62rem] font-bold uppercase tracking-[0.09em]"
                              style={{ color: "var(--muted)" }}
                            >
                              Hash chain &amp; raw fields
                            </p>
                            <pre className="aw-code mt-1 max-h-44 overflow-auto text-[0.68rem]">
{`prevEventHash : ${item.prevEventHash}
currentHash   : ${item.currentEventHash}
decision      : ${item.decision}
attackType    : ${item.attackType}
provenance    : ${item.provenance}
sessionTaint  : ${item.sessionTaint}
riskScore     : ${item.riskScore}
modelUsed     : ${item.modelUsed}`}
                            </pre>
                          </div>
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}

        {batches.length === 0 && !busy && (
          <div
            className="flex items-start gap-3 rounded-xl border border-dashed px-4 py-4 text-sm"
            style={{ borderColor: "var(--line-strong)", color: "var(--muted)" }}
          >
            <ShieldCheck
              size={18}
              style={{ color: "var(--accent)" }}
              className="mt-0.5 shrink-0"
            />
            <p className="leading-relaxed">
              Pick a scenario above, or run all three. Every demo uses a real
              access token and signed request through the same 7-step pipeline —
              no bypass. Demo calls count toward your daily inspection allowance.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
