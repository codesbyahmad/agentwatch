"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  GitBranch,
  RefreshCw,
  ShieldX,
  Target,
  TrendingUp,
} from "lucide-react";
import ErrorBanner from "./ErrorBanner";
import EmptyState from "./EmptyState";
import { ChartSkeleton, KpiSkeleton, ListSkeleton } from "./Skeleton";
import { DecisionBadge, RiskBadge } from "./Badges";
import SimulatorPanel from "./SimulatorPanel";
import InfoTip from "./InfoTip";
import {
  eventHeadline,
  formatNumber,
  formatPercent,
  formatRelative,
} from "./format";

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
      label: "Total checked",
      value: formatNumber(totals?.inspected || 0),
      sub: "Every AI tool call inspected",
      icon: Activity,
      tone: "info",
    },
    {
      label: "Blocked",
      value: formatNumber(totals?.blocked || 0),
      sub:
        blockRate === null
          ? "No calls checked yet"
          : `${formatPercent(blockRate)} of checked calls stopped`,
      icon: ShieldX,
      tone: "danger",
    },
    {
      label: "Flagged",
      value: formatNumber(totals?.flagged || 0),
      sub: "Suspicious calls held for review",
      icon: AlertTriangle,
      tone: "warn",
    },
    {
      label: "Allowed",
      value: formatNumber(totals?.allowed || 0),
      sub: "Safe calls that ran normally",
      icon: CheckCircle2,
      tone: "ok",
    },
  ];

  const insights = [
    {
      label: "Tainted sessions",
      value: formatNumber(stats?.activeTaintAlerts || 0),
      sub: "Blocked from sending data out",
      tip: "A session becomes tainted after it reads untrusted external content. Outbound and changing tools are then blocked.",
      icon: GitBranch,
      tone: "warn",
    },
    {
      label: "Judge precision",
      value: formatPercent(feedback?.precision),
      sub:
        feedback?.total > 0
          ? `Recall ${formatPercent(feedback.recall)} · ${feedback.total} feedback ${feedback.total === 1 ? "vote" : "votes"}`
          : "Mark results in Events to tune this score",
      tip: "Precision is the share of flagged or blocked calls reviewers marked accurate. Recall is the share of real problems reviewers confirmed.",
      icon: Target,
      tone: "ok",
    },
    {
      label: "Active agents",
      value: stats?.agents
        ? `${formatNumber(stats.agents.active)} of ${formatNumber(stats.agents.total)}`
        : "—",
      sub: "Agents allowed to run",
      tip: "Counts agents with Active status. Revoked agents cannot create new access tokens.",
      icon: Bot,
      tone: "info",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="aw-eyebrow">Overview</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--muted)" }}>
            Here&apos;s what your AI agents did — and what AgentWatch stopped.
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
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div key={kpi.label} className="aw-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className="text-xs font-semibold"
                      style={{ color: "var(--muted)" }}
                    >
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
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: "var(--muted)" }}
                  >
                    {kpi.sub}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {insights.map((insight) => {
              const Icon = insight.icon;
              return (
                <div key={insight.label} className="aw-card flex items-start gap-3 p-4">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={TONES[insight.tone]}
                  >
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p
                        className="text-xs font-semibold"
                        style={{ color: "var(--muted)" }}
                      >
                        {insight.label}
                      </p>
                      <InfoTip label={`About ${insight.label}`}>
                        {insight.tip}
                      </InfoTip>
                    </div>
                    <p className="mt-1 text-xl font-bold tabular-nums tracking-tight">
                      {insight.value}
                    </p>
                    <p
                      className="mt-0.5 text-xs leading-relaxed"
                      style={{ color: "var(--muted)" }}
                    >
                      {insight.sub}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <SimulatorPanel onComplete={loadStats} />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="aw-card p-5 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-bold">Risk trend</h2>
                <InfoTip label="About risk score (0–100)">
                  <span className="font-semibold" style={{ color: "var(--ink)" }}>
                    Risk score (0–100)
                  </span>{" "}
                  estimates how dangerous a call looks. Low: 0–39 · Medium: 40–69
                  · Critical: 70–100. Hover the chart to see each day&apos;s
                  average.
                </InfoTip>
              </div>
              <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                Daily average risk score · last 14 days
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
                  title="Nothing checked yet"
                  description="Run a demo above — your daily risk trend will appear here."
                />
              </div>
            )}
          </div>
        </section>

        <section className="aw-card p-5">
          <div>
            <h2 className="text-base font-bold">Threat types</h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              What got flagged or blocked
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
                  title="No threats recorded yet"
                  description="Flagged and blocked calls will be grouped here by threat type."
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
            <h2 className="text-base font-bold">Recent AI calls</h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              Latest results across all of your agents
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
                className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  borderTop: index === 0 ? "none" : "1px solid var(--line)",
                }}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <DecisionBadge decision={item.decision} className="mt-0.5" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {item.toolName} · {eventHeadline(item)}
                    </p>
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: "var(--muted)" }}
                    >
                      {item.agentName} · {formatRelative(item.createdAt)}
                    </p>
                  </div>
                </div>
                <RiskBadge
                  score={item.riskScore}
                  className="shrink-0 self-start sm:self-center"
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Activity}
            title="No AI calls yet"
            description="Run a demo above to watch AgentWatch check real signed requests."
          />
        )}
      </section>
    </div>
  );
}
