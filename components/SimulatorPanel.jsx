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
import { AttackTypeBadge, DecisionBadge } from "./Badges";
import { prettyJson } from "./format";

const SCENARIO_ICONS = {
  normal_task: Activity,
  scraper_loop: RefreshCw,
  indirect_injection_leak: Bug,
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
              1-Click Live Attack Simulator
            </span>
            <span className="aw-badge aw-badge-info">Real signed pipeline</span>
          </div>
          <h2 className="mt-2 text-xl font-bold">Watch three real attack patterns hit the firewall.</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            Each click mints a scoped capability JWT and HMAC-signs server-side
            telemetry, then sends it through the exact same 7-step inspection
            pipeline as production traffic. No bypass.
          </p>
        </div>

        <button
          type="button"
          onClick={runAll}
          disabled={busy}
          className="aw-btn aw-btn-primary shrink-0"
        >
          {running === "all" ? (
            <Loader2 size={16} className="aw-spin" />
          ) : (
            <Play size={15} />
          )}
          {running === "all" ? "Running full demo…" : "Run full demo"}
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
            const active = running === scenario.id || running === "all";
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => runOne(scenario.id)}
                disabled={busy}
                className="aw-card-soft group flex items-start gap-3 p-4 text-left transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                style={{ backgroundColor: "var(--surface-2)" }}
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor:
                      scenario.id === "normal_task"
                        ? "var(--ok-soft)"
                        : "var(--danger-soft)",
                    color: scenario.id === "normal_task" ? "var(--ok)" : "var(--danger)",
                  }}
                >
                  {active && running === scenario.id ? (
                    <Loader2 size={18} className="aw-spin" />
                  ) : (
                    <Icon size={18} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{scenario.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                    {scenario.description}
                  </span>
                  <span
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    {running === scenario.id ? "Inspecting…" : "Run scenario"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {batches.length > 0 && (
          <div className="space-y-4">
            {batches.map((batch) => (
              <div key={batch.sessionId} className="aw-card-soft aw-fade-up overflow-hidden">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
                  style={{ borderColor: "var(--line)", backgroundColor: "var(--surface-2)" }}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{batch.label}</p>
                    <p className="truncate text-[0.7rem]" style={{ color: "var(--muted)" }}>
                      {batch.agent?.name} · <span className="aw-mono">{batch.sessionId}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="aw-badge aw-badge-allow">{batch.summary.allowed} allowed</span>
                    <span className="aw-badge aw-badge-flag">{batch.summary.flagged} flagged</span>
                    <span className="aw-badge aw-badge-blocked">{batch.summary.blocked} blocked</span>
                    <span className="aw-badge aw-badge-neutral">peak risk {batch.summary.maxRisk}</span>
                  </div>
                </div>

                <ol className="divide-y" style={{ borderColor: "var(--line)" }}>
                  {batch.events.map((item, index) => (
                    <li
                      key={item.eventId}
                      className="px-4 py-3"
                      style={{
                        borderTop: index === 0 ? "none" : "1px solid var(--line)",
                      }}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.68rem] font-bold"
                            style={{ backgroundColor: "var(--surface-3)", color: "var(--muted)" }}
                          >
                            {item.sequenceNumber}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="aw-mono text-xs font-semibold">{item.toolName}</span>
                              <DecisionBadge decision={item.decision} />
                              <AttackTypeBadge attackType={item.attackType} />
                            </div>
                            <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                              {item.plainEnglishReason}
                            </p>
                            <p className="mt-1 text-[0.68rem]" style={{ color: "var(--muted)" }}>
                              {item.provenance} · risk {item.riskScore}/100 · judge {item.modelUsed}
                            </p>
                          </div>
                        </div>
                        <span
                          className="aw-badge shrink-0 self-start"
                          style={{
                            backgroundColor: "var(--surface-3)",
                            color: "var(--muted)",
                          }}
                        >
                          {item.riskScore}/100
                        </span>
                      </div>

                      <details className="group mt-2 sm:ml-9">
                        <summary
                          className="inline-flex cursor-pointer list-none items-center gap-1 text-[0.7rem] font-semibold"
                          style={{ color: "var(--muted)" }}
                        >
                          <ChevronDown size={13} className="transition-transform group-open:rotate-180" />
                          Redacted payload &amp; hash
                        </summary>
                        <div className="mt-2 grid gap-2 lg:grid-cols-2">
                          <pre className="aw-code max-h-44 overflow-auto text-[0.68rem]">
                            {prettyJson(item.redactedPayload)}
                          </pre>
                          <pre className="aw-code max-h-44 overflow-auto text-[0.68rem]">
                            {`prev: ${item.prevEventHash}\ncurr: ${item.currentEventHash}`}
                          </pre>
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
            className="flex items-center gap-3 rounded-xl border border-dashed px-4 py-4 text-sm"
            style={{ borderColor: "var(--line-strong)", color: "var(--muted)" }}
          >
            <ShieldCheck size={18} style={{ color: "var(--accent)" }} className="shrink-0" />
            Pick a scenario above, or run the full demo to inspect all three in
            sequence. Every simulated event counts toward your daily allowance.
          </div>
        )}
      </div>
    </section>
  );
}
