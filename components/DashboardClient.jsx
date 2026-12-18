"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Activity,
  ArrowRight,
  Bot,
  GitBranch,
  RefreshCw,
  ShieldX,
  Target,
  TrendingUp,
} from "lucide-react";
import ErrorBanner from "./ErrorBanner";
import EmptyState from "./EmptyState";
import { ChartSkeleton, KpiSkeleton, ListSkeleton } from "./Skeleton";
import { AttackTypeBadge, DecisionBadge } from "./Badges";
import SimulatorPanel from "./SimulatorPanel";
import { formatNumber, formatPercent, formatRelative } from "./format";

const RiskTrendChart = dynamic(() => import("./RiskTrendChart"), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});

const AttackVectorChart = dynamic(() => import("./AttackVectorChart"), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});

const TONES = {
  info: { backgroundColor: "var(--info-soft)", color: "var(--info)" },
  danger: { backgroundColor: "var(--danger-soft)", color: "var(--danger)" },
  warn: { backgroundColor: "var(--warn-soft)", color: "var(--warn)" },
  ok: { backgroundColor: "var(--ok-soft)", color: "var(--ok)" },
};

export default function DashboardClient({ user }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async () => {
    try {
      setError("");
      const response = await fetch("/api/stats", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not load dashboard metrics.");
      }
      setStats(data);
    } catch (err) {
      setError(err?.message || "Could not load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  function handleRetry() {
    setLoading(true);
    loadStats();
  }

  const firstName = String(user?.name || "there").trim().split(/\s+/)[0];
  const totals = stats?.totals;
  const feedback = stats?.feedback;
  const blockRate =
    totals && totals.inspected > 0 ? totals.blocked / totals.inspected : null;

  const kpis = [
    {
      label: "Total inspected",
      value: formatNumber(totals?.inspected || 0),
      sub: `${formatNumber(totals?.allowed || 0)} allowed · ${formatNumber(totals?.flagged || 0)} flagged`,
      icon: Activity,
      tone: "info",
    },
    {
      label: "Threats blocked",
      value: formatNumber(totals?.blocked || 0),
      sub:
        blockRate === null
          ? "No traffic inspected yet"
          : `${formatPercent(blockRate)} of inspected traffic`,
      icon: ShieldX,
      tone: "danger",
    },
    {
      label: "Active taint alerts",
      value: formatNumber(stats?.activeTaintAlerts || 0),
      sub: "Sessions tainted by untrusted data",
      icon: GitBranch,
      tone: "warn",
    },
    {
      label: "Judge precision",
      value: formatPercent(feedback?.precision),
      sub:
        feedback?.total > 0
          ? `Recall ${formatPercent(feedback.recall)} · ${feedback.total} feedback votes`
          : "Mark verdicts in Events to calibrate",
      icon: Target,
      tone: "ok",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="aw-eyebrow">Command center</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--muted)" }}>
            Every agent action, verdict, and leak attempt in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleRetry}
            disabled={loading}
            className="aw-btn aw-btn-secondary aw-btn-sm"
          >
            <RefreshCw size={14} className={loading ? "aw-spin" : ""} />
            Refresh
          </button>
          <Link href="/agents" className="aw-btn aw-btn-secondary aw-btn-sm">
            <Bot size={14} />
            Manage agents
          </Link>
          <Link href="/events" className="aw-btn aw-btn-primary aw-btn-sm">
            All events
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={handleRetry} />}

      {loading && !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <KpiSkeleton key={item} />
          ))}
        </div>
      ) : stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="aw-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                    {kpi.label}
                  </p>
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={TONES[kpi.tone]}
                  >
                    <Icon size={17} />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight">
                  {kpi.value}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  {kpi.sub}
                </p>
              </div>
            );
          })}
        </div>
      ) : null}

      <SimulatorPanel onComplete={loadStats} />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="aw-card p-5 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Risk trend</h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                Average risk score per day · last 14 days
              </p>
            </div>
            <span className="aw-badge aw-badge-info">
              <TrendingUp size={12} />
              Live
            </span>
          </div>
          <div className="mt-4">
            {loading && !stats ? (
              <ChartSkeleton />
            ) : totals?.inspected > 0 ? (
              <RiskTrendChart data={stats.riskTrend} />
            ) : (
              <div className="flex min-h-[260px] items-center justify-center">
                <EmptyState
                  icon={TrendingUp}
                  title="No risk history yet"
                  description="Run the normal task or an attack simulation above to populate the 14-day risk trend."
                />
              </div>
            )}
          </div>
        </section>

        <section className="aw-card p-5">
          <div>
            <h2 className="text-base font-bold">Attack vectors</h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              Distribution by classification
            </p>
          </div>
          <div className="mt-5">
            {loading && !stats ? (
              <div className="space-y-4">
                <div className="mx-auto h-40 w-40 rounded-full aw-skeleton" />
                <div className="aw-skeleton h-3 w-full" />
                <div className="aw-skeleton h-3 w-4/5" />
              </div>
            ) : stats?.attackDistribution?.length > 0 ? (
              <AttackVectorChart data={stats.attackDistribution} />
            ) : (
              <div className="flex min-h-[220px] items-center justify-center">
                <EmptyState
                  icon={ShieldX}
                  title="Nothing classified yet"
                  description="Attack types appear here after inspections run."
                />
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="aw-card overflow-hidden">
        <div
          className="flex items-center justify-between gap-3 border-b p-5"
          style={{ borderColor: "var(--line)" }}
        >
          <div>
            <h2 className="text-base font-bold">Recent inspections</h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              Latest verdicts across all of your agents
            </p>
          </div>
          <Link href="/events" className="aw-link shrink-0 text-sm">
            View all
          </Link>
        </div>

        {loading && !stats ? (
          <div className="p-5">
            <ListSkeleton rows={3} />
          </div>
        ) : stats?.recentEvents?.length > 0 ? (
          <ul>
            {stats.recentEvents.map((item, index) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  borderTop: index === 0 ? "none" : "1px solid var(--line)",
                }}
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <DecisionBadge decision={item.decision} />
                  <span className="aw-mono text-xs font-semibold">{item.toolName}</span>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    {item.agentName}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
                  <AttackTypeBadge attackType={item.attackType} />
                  <span className="tabular-nums">risk {item.riskScore}</span>
                  <span>·</span>
                  <span>{formatRelative(item.createdAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Activity}
            title="No inspections yet"
            description="Run the 1-click simulator above, or send HMAC-signed telemetry to /api/v1/inspect with a scoped capability token."
          />
        )}
      </section>
    </div>
  );
}
