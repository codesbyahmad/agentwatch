"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  ATTACK_TYPES,
  ATTACK_TYPE_LABELS,
  DECISIONS,
} from "@/lib/constants.js";
import ErrorBanner from "./ErrorBanner";
import EmptyState from "./EmptyState";
import { ListSkeleton, Skeleton } from "./Skeleton";
import { AttackTypeBadge, DecisionBadge } from "./Badges";
import {
  formatDateTime,
  formatRelative,
  prettyJson,
} from "./format";

function MetaItem({ label, children }) {
  return (
    <div className="aw-card-soft min-w-0 p-3" style={{ backgroundColor: "var(--surface)" }}>
      <dt
        className="text-[0.64rem] font-bold uppercase tracking-[0.09em]"
        style={{ color: "var(--muted)" }}
      >
        {label}
      </dt>
      <dd className="mt-1 break-words text-xs font-medium">{children}</dd>
    </div>
  );
}

export default function EventsExplorer() {
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [agents, setAgents] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState("");
  const [attackType, setAttackType] = useState("");
  const [agentId, setAgentId] = useState("");
  const [page, setPage] = useState(1);

  const [expandedId, setExpandedId] = useState(null);
  const [details, setDetails] = useState({});
  const [feedbackDraft, setFeedbackDraft] = useState({});
  const [feedbackBusy, setFeedbackBusy] = useState(null);
  const [feedbackError, setFeedbackError] = useState({});

  // Debounce the search box.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load agents for the filter dropdown (optional enhancement).
  useEffect(() => {
    let cancelled = false;
    async function loadAgents() {
      try {
        const response = await fetch("/api/agents", { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!cancelled && response.ok) setAgents(data.agents || []);
      } catch {
        // The filter simply stays empty if agents cannot be loaded.
      }
    }
    loadAgents();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "10");
      if (decision) params.set("decision", decision);
      if (attackType) params.set("attackType", attackType);
      if (agentId) params.set("agentId", agentId);
      if (search) params.set("search", search);

      const response = await fetch(`/api/events?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not load event history.");
      }
      setEvents(data.events || []);
      setPagination(
        data.pagination || { page, limit: 10, total: 0, totalPages: 1 }
      );
    } catch (err) {
      setError(err?.message || "Could not load event history.");
    } finally {
      setLoading(false);
    }
  }, [page, search, decision, attackType, agentId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  async function fetchDetail(id) {
    setDetails((prev) => ({
      ...prev,
      [id]: { loading: true, error: "", data: prev[id]?.data || null },
    }));
    try {
      const response = await fetch(`/api/events/${id}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not load event detail.");
      }
      setDetails((prev) => ({
        ...prev,
        [id]: { loading: false, error: "", data },
      }));
      setFeedbackDraft((prev) => ({
        ...prev,
        [id]:
          prev[id] !== undefined
            ? prev[id]
            : data.feedback?.note || "",
      }));
    } catch (err) {
      setDetails((prev) => ({
        ...prev,
        [id]: {
          loading: false,
          error: err?.message || "Could not load event detail.",
          data: null,
        },
      }));
    }
  }

  function toggleExpand(id) {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    const cached = details[id];
    if (!cached || cached.error) {
      fetchDetail(id);
    }
  }

  async function submitFeedback(eventId, wasAccurate) {
    setFeedbackBusy(eventId);
    setFeedbackError((prev) => ({ ...prev, [eventId]: "" }));
    try {
      const response = await fetch(`/api/events/${eventId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wasAccurate,
          note: feedbackDraft[eventId] || "",
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not save feedback.");
      }
      setDetails((prev) => {
        const existing = prev[eventId];
        if (!existing?.data) return prev;
        return {
          ...prev,
          [eventId]: {
            ...existing,
            data: { ...existing.data, feedback: data.feedback },
          },
        };
      });
    } catch (err) {
      setFeedbackError((prev) => ({
        ...prev,
        [eventId]: err?.message || "Could not save feedback.",
      }));
    } finally {
      setFeedbackBusy(null);
    }
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setDecision("");
    setAttackType("");
    setAgentId("");
    setPage(1);
  }

  const hasFilters = Boolean(search || decision || attackType || agentId);
  const firstIndex = (pagination.page - 1) * pagination.limit + 1;
  const lastIndex = Math.min(
    pagination.page * pagination.limit,
    pagination.total
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="aw-eyebrow">Audit trail</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
            Traffic &amp; trajectory log
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm" style={{ color: "var(--muted)" }}>
            Search every verdict, expand the redacted technical trace, verify the
            SHA-256 hash chain, and tell us whether the judge got it right.
          </p>
        </div>
        <button
          type="button"
          onClick={loadEvents}
          disabled={loading}
          className="aw-btn aw-btn-secondary aw-btn-sm self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? "aw-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && events.length > 0 && (
        <ErrorBanner message={error} onRetry={loadEvents} />
      )}

      <section className="aw-card p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.5fr_0.8fr_0.9fr_0.9fr_auto]">
          <div>
            <label htmlFor="events-search" className="aw-label">
              Search
            </label>
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--muted)" }}
              />
              <input
                id="events-search"
                className="aw-input pl-9"
                placeholder="Tool, reason, or attack type"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                maxLength={120}
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-decision" className="aw-label">
              Verdict
            </label>
            <select
              id="filter-decision"
              className="aw-input"
              value={decision}
              onChange={(event) => {
                setDecision(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All verdicts</option>
              {DECISIONS.map((item) => (
                <option key={item} value={item}>
                  {item === "ALLOW" ? "Allowed" : item === "FLAG" ? "Flagged" : "Blocked"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-attack" className="aw-label">
              Attack type
            </label>
            <select
              id="filter-attack"
              className="aw-input"
              value={attackType}
              onChange={(event) => {
                setAttackType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All attack types</option>
              {ATTACK_TYPES.map((item) => (
                <option key={item} value={item}>
                  {ATTACK_TYPE_LABELS[item] || item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-agent" className="aw-label">
              Agent
            </label>
            <select
              id="filter-agent"
              className="aw-input"
              value={agentId}
              onChange={(event) => {
                setAgentId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All agents</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasFilters && !searchInput}
              className="aw-btn aw-btn-ghost aw-btn-sm h-[38px] w-full xl:w-auto"
            >
              <X size={14} />
              Clear
            </button>
          </div>
        </div>
      </section>

      {loading && events.length === 0 ? (
        <ListSkeleton rows={4} />
      ) : error && events.length === 0 ? (
        <div className="aw-card p-5">
          <ErrorBanner message={error} onRetry={loadEvents} />
        </div>
      ) : loading ? (
        <ListSkeleton rows={4} />
      ) : events.length === 0 ? (
        <div className="aw-card">
          {hasFilters ? (
            <EmptyState
              icon={Search}
              title="No events match these filters"
              description="Try a broader search term or clear the verdict, attack type, and agent filters."
              action={
                <button type="button" onClick={clearFilters} className="aw-btn aw-btn-secondary">
                  <X size={15} />
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={Activity}
              title="No traffic inspected yet"
              description="Run the 1-click attack simulator on the dashboard, or send HMAC-signed telemetry to /api/v1/inspect with a scoped capability token."
              action={
                <Link href="/dashboard" className="aw-btn aw-btn-primary">
                  Open the dashboard
                </Link>
              }
            />
          )}
        </div>
      ) : (
        <section className="aw-card overflow-hidden">
          <div>
            {events.map((event, index) => {
              const open = expandedId === event.id;
              const detail = details[event.id];
              const detailData = detail?.data;
              const ev = detailData?.event;
              const integrity = detailData?.integrity;
              const trajectory = detailData?.trajectory;
              const feedback = detailData?.feedback;

              return (
                <div
                  key={event.id}
                  style={{
                    borderTop: index === 0 ? "none" : "1px solid var(--line)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(event.id)}
                    aria-expanded={open}
                    className="flex w-full items-start gap-3 p-4 text-left transition-colors sm:p-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <DecisionBadge decision={event.decision} />
                        <span className="aw-mono text-xs font-semibold sm:text-sm">
                          {event.toolName}
                        </span>
                        <AttackTypeBadge attackType={event.attackType} />
                      </div>
                      <p
                        className="mt-1.5 line-clamp-2 text-xs leading-relaxed sm:text-sm"
                        style={{ color: "var(--ink-soft)" }}
                      >
                        {event.plainEnglishReason}
                      </p>
                      <div
                        className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem]"
                        style={{ color: "var(--muted)" }}
                      >
                        <span>{event.agentName}</span>
                        <span>·</span>
                        <span>seq #{event.sequenceNumber}</span>
                        <span>·</span>
                        <span title={formatDateTime(event.createdAt)}>
                          {formatRelative(event.createdAt)}
                        </span>
                        <span>·</span>
                        <span className="aw-mono">{event.id.slice(-6)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span
                        className="text-xs font-bold tabular-nums"
                        style={{
                          color:
                            event.riskScore >= 70
                              ? "var(--danger)"
                              : event.riskScore >= 40
                                ? "var(--warn)"
                                : "var(--ok)",
                        }}
                      >
                        risk {event.riskScore}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[0.7rem] font-semibold"
                        style={{ color: "var(--muted)" }}
                      >
                        {open ? "Hide" : "Details"}
                        <ChevronDown
                          size={14}
                          className={`transition-transform ${open ? "rotate-180" : ""}`}
                        />
                      </span>
                    </div>
                  </button>

                  {open && (
                    <div
                      className="space-y-4 border-t px-4 pb-5 pt-4 sm:px-5"
                      style={{
                        borderColor: "var(--line)",
                        backgroundColor: "var(--surface-2)",
                      }}
                    >
                      {detail?.loading && (
                        <div className="space-y-3">
                          <Skeleton className="h-4 w-1/3" />
                          <Skeleton className="h-20 w-full" />
                          <Skeleton className="h-4 w-1/2" />
                          <Skeleton className="h-28 w-full" />
                        </div>
                      )}

                      {detail?.error && (
                        <ErrorBanner
                          message={detail.error}
                          onRetry={() => fetchDetail(event.id)}
                        />
                      )}

                      {detailData && ev && integrity && (
                        <>
                          <div
                            className="aw-card-soft p-3.5"
                            style={{ backgroundColor: "var(--surface)" }}
                          >
                            <p
                              className="text-[0.64rem] font-bold uppercase tracking-[0.09em]"
                              style={{ color: "var(--muted)" }}
                            >
                              Plain-English reason
                            </p>
                            <p className="mt-1 text-sm leading-relaxed">
                              {ev.plainEnglishReason}
                            </p>
                          </div>

                          <div
                            className="flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            style={{
                              borderColor: integrity.valid
                                ? "color-mix(in srgb, var(--ok) 35%, transparent)"
                                : "color-mix(in srgb, var(--danger) 35%, transparent)",
                              backgroundColor: integrity.valid
                                ? "var(--ok-soft)"
                                : "var(--danger-soft)",
                            }}
                          >
                            <div
                              className="flex items-start gap-2.5"
                              style={{
                                color: integrity.valid ? "var(--ok)" : "var(--danger)",
                              }}
                            >
                              {integrity.valid ? (
                                <ShieldCheck size={18} className="mt-0.5 shrink-0" />
                              ) : (
                                <ShieldAlert size={18} className="mt-0.5 shrink-0" />
                              )}
                              <div>
                                <p className="text-sm font-bold">
                                  {integrity.valid
                                    ? "Hash chain verified"
                                    : "Hash chain integrity check failed"}
                                </p>
                                <p
                                  className="mt-0.5 text-xs leading-relaxed"
                                  style={{ color: "var(--ink-soft)" }}
                                >
                                  {integrity.valid
                                    ? "Recomputed SHA-256 matches the stored hash and links correctly to the previous event."
                                    : "The stored hash does not match this event's contents or its previous hash link. This record may have been tampered with."}
                                </p>
                              </div>
                            </div>
                            <span
                              className="aw-badge shrink-0 self-start sm:self-center"
                              style={{
                                backgroundColor: "var(--surface)",
                                color: integrity.valid ? "var(--ok)" : "var(--danger)",
                              }}
                            >
                              seq #{ev.sequenceNumber}
                            </span>
                          </div>

                          <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                            <MetaItem label="Agent">{ev.agentName}</MetaItem>
                            <MetaItem label="Session">
                              <span className="aw-mono break-all">
                                {trajectory?.sessionId || "—"}
                              </span>
                            </MetaItem>
                            <MetaItem label="Provenance">{ev.provenance}</MetaItem>
                            <MetaItem label="Session taint">
                              {trajectory?.taintLevel || "—"}
                            </MetaItem>
                            <MetaItem label="Risk score">{ev.riskScore}/100</MetaItem>
                            <MetaItem label="Attack type">
                              {ATTACK_TYPE_LABELS[ev.attackType] || ev.attackType}
                            </MetaItem>
                            <MetaItem label="Judge model">{ev.modelUsed}</MetaItem>
                            <MetaItem label="Recorded">
                              {formatDateTime(ev.createdAt)}
                            </MetaItem>
                          </dl>

                          <div>
                            <p
                              className="text-[0.64rem] font-bold uppercase tracking-[0.09em]"
                              style={{ color: "var(--muted)" }}
                            >
                              Hash chain
                            </p>
                            <pre className="aw-code aw-scroll mt-1.5 overflow-x-auto whitespace-pre-wrap break-all text-[0.68rem]">
{`prevEventHash  : ${ev.prevEventHash}
currentHash    : ${ev.currentEventHash}
recomputedHash : ${integrity.recomputedHash}`}
                            </pre>
                          </div>

                          <details className="group">
                            <summary
                              className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold"
                              style={{ color: "var(--muted)" }}
                            >
                              <ChevronDown
                                size={14}
                                className="transition-transform group-open:rotate-180"
                              />
                              Technical JSON trace (redacted payload, links &amp; integrity)
                            </summary>
                            <pre className="aw-code aw-scroll mt-2 max-h-80 overflow-auto text-[0.68rem]">
                              {prettyJson({ event: ev, integrity, trajectory })}
                            </pre>
                          </details>

                          <div
                            className="aw-card-soft p-4"
                            style={{ backgroundColor: "var(--surface)" }}
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <p className="text-sm font-bold">Was this verdict right?</p>
                                <p
                                  className="mt-0.5 text-xs"
                                  style={{ color: "var(--muted)" }}
                                >
                                  Your feedback calibrates precision and recall on the
                                  dashboard.
                                </p>
                              </div>
                              {feedback && (
                                <span className="aw-badge aw-badge-info shrink-0 self-start">
                                  Saved: {feedback.wasAccurate ? "Accurate" : "False Positive"}
                                </span>
                              )}
                            </div>

                            <div className="mt-3 flex flex-col gap-2 lg:flex-row">
                              <input
                                className="aw-input flex-1"
                                placeholder="Optional note for the audit log…"
                                value={feedbackDraft[ev.id] ?? ""}
                                onChange={(event) =>
                                  setFeedbackDraft((prev) => ({
                                    ...prev,
                                    [ev.id]: event.target.value,
                                  }))
                                }
                                maxLength={500}
                                aria-label="Optional feedback note"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => submitFeedback(ev.id, true)}
                                  disabled={feedbackBusy === ev.id}
                                  className={`aw-btn aw-btn-sm flex-1 lg:flex-none ${
                                    feedback?.wasAccurate === true
                                      ? "aw-btn-primary"
                                      : "aw-btn-secondary"
                                  }`}
                                >
                                  {feedbackBusy === ev.id ? (
                                    <Loader2 size={14} className="aw-spin" />
                                  ) : (
                                    <ThumbsUp size={14} />
                                  )}
                                  Accurate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => submitFeedback(ev.id, false)}
                                  disabled={feedbackBusy === ev.id}
                                  className={`aw-btn aw-btn-sm flex-1 lg:flex-none ${
                                    feedback?.wasAccurate === false
                                      ? "aw-btn-danger"
                                      : "aw-btn-secondary"
                                  }`}
                                >
                                  <ThumbsDown size={14} />
                                  False Positive
                                </button>
                              </div>
                            </div>

                            {feedbackError[ev.id] && (
                              <div className="mt-3">
                                <ErrorBanner
                                  message={feedbackError[ev.id]}
                                  onDismiss={() =>
                                    setFeedbackError((prev) => ({
                                      ...prev,
                                      [ev.id]: "",
                                    }))
                                  }
                                />
                              </div>
                            )}

                            {feedback?.note && (
                              <p
                                className="mt-2 text-xs"
                                style={{ color: "var(--muted)" }}
                              >
                                Saved note: “{feedback.note}”
                              </p>
                            )}
                            {feedback && (
                              <p
                                className="mt-1 text-[0.68rem]"
                                style={{ color: "var(--muted)" }}
                              >
                                Last updated {formatDateTime(feedback.createdAt)}
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div
            className="flex flex-col items-center justify-between gap-3 border-t px-4 py-4 sm:flex-row"
            style={{ borderColor: "var(--line)" }}
          >
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Showing{" "}
              <span className="font-semibold" style={{ color: "var(--ink)" }}>
                {firstIndex}–{lastIndex}
              </span>{" "}
              of{" "}
              <span className="font-semibold" style={{ color: "var(--ink)" }}>
                {pagination.total}
              </span>{" "}
              events
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                disabled={pagination.page <= 1}
                className="aw-btn aw-btn-secondary aw-btn-sm"
              >
                <ChevronLeft size={14} />
                Previous
              </button>
              <span
                className="px-2 text-xs font-semibold tabular-nums"
                style={{ color: "var(--muted)" }}
              >
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPage((value) => Math.min(pagination.totalPages, value + 1))
                }
                disabled={pagination.page >= pagination.totalPages}
                className="aw-btn aw-btn-secondary aw-btn-sm"
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
