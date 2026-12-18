"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Bot,
  Check,
  CheckCircle2,
  Info,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { TOOL_PRESETS } from "@/lib/constants.js";
import ErrorBanner from "./ErrorBanner";
import EmptyState from "./EmptyState";
import Modal from "./Modal";
import CopyButton from "./CopyButton";
import { AgentStatusBadge } from "./Badges";
import { ListSkeleton } from "./Skeleton";
import {
  formatDateTime,
  formatRelative,
  generateSessionId,
} from "./format";

function extractError(data, fallback) {
  const detail = Array.isArray(data?.details)
    ? data.details.map((item) => item?.message).filter(Boolean).join(" ")
    : "";
  return [data?.error || fallback, detail].filter(Boolean).join(" ");
}

export default function AgentsManager() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create agent
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [selectedTools, setSelectedTools] = useState([
    "search_docs",
    "summarize_text",
  ]);
  const [customTool, setCustomTool] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [secretModal, setSecretModal] = useState(null);

  // Mint token
  const [mintTarget, setMintTarget] = useState(null);
  const [mintSessionId, setMintSessionId] = useState("");
  const [mintTtl, setMintTtl] = useState(600);
  const [mintTools, setMintTools] = useState([]);
  const [minting, setMinting] = useState(false);
  const [mintError, setMintError] = useState("");
  const [minted, setMinted] = useState(null);
  const [revokingMinted, setRevokingMinted] = useState(false);

  // Revoke by jti
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeJti, setRevokeJti] = useState("");
  const [revokeSessionId, setRevokeSessionId] = useState("");
  const [revokeError, setRevokeError] = useState("");
  const [revokeBusy, setRevokeBusy] = useState(false);

  const loadAgents = useCallback(async () => {
    try {
      setError("");
      const response = await fetch("/api/agents", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not load your agents.");
      }
      setAgents(data.agents || []);
    } catch (err) {
      setError(err?.message || "Could not load your agents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  function handleRetry() {
    setLoading(true);
    loadAgents();
  }

  function toggleSelectedTool(tool) {
    setSelectedTools((prev) =>
      prev.includes(tool) ? prev.filter((item) => item !== tool) : [...prev, tool]
    );
  }

  function addCustomTool() {
    const value = customTool.trim();
    if (!value) return;
    setSelectedTools((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setCustomTool("");
  }

  async function handleCreate(event) {
    event.preventDefault();
    setFormError("");

    if (name.trim().length < 2) {
      setFormError("Agent name must be at least 2 characters.");
      return;
    }
    if (selectedTools.length === 0) {
      setFormError("Select at least one allowed tool for this agent.");
      return;
    }

    setCreating(true);
    try {
      const response = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), allowedTools: selectedTools }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(extractError(data, "Could not create the agent."));
      }
      setAgents((prev) => [data.agent, ...prev]);
      setName("");
      setSelectedTools(["search_docs", "summarize_text"]);
      setCustomTool("");
      setCreateOpen(false);
      setSecretModal({
        agent: data.agent,
        signingSecret: data.signingSecret,
        warning: data.warning,
      });
      setSuccess(
        `Agent "${data.agent.name}" created. Copy its one-time signing secret now.`
      );
    } catch (err) {
      setFormError(err?.message || "Could not create the agent.");
    } finally {
      setCreating(false);
    }
  }

  function openMint(agent) {
    setMintTarget(agent);
    setMintSessionId(generateSessionId("session"));
    setMintTtl(600);
    setMintTools([...agent.allowedTools]);
    setMintError("");
    setMinted(null);
    setRevokingMinted(false);
  }

  function closeMint() {
    setMintTarget(null);
    setMinted(null);
    setMintError("");
    setMinting(false);
    setRevokingMinted(false);
  }

  function toggleMintTool(tool) {
    setMintTools((prev) =>
      prev.includes(tool) ? prev.filter((item) => item !== tool) : [...prev, tool]
    );
  }

  async function handleMint(event) {
    event.preventDefault();
    setMintError("");
    if (!mintTarget) return;
    if (mintTools.length === 0) {
      setMintError("Select at least one tool to scope this capability token.");
      return;
    }

    setMinting(true);
    try {
      const response = await fetch(`/api/agents/${mintTarget.id}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: mintSessionId.trim() || undefined,
          ttlSeconds: Number(mintTtl),
          allowedTools: mintTools,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(extractError(data, "Could not mint the capability token."));
      }
      setMinted(data);
      setSuccess("Capability token minted. Copy it now — it cannot be retrieved later.");
    } catch (err) {
      setMintError(err?.message || "Could not mint the capability token.");
    } finally {
      setMinting(false);
    }
  }

  async function handleRevokeMinted() {
    if (!minted || !mintTarget) return;
    setMintError("");
    setRevokingMinted(true);
    try {
      const response = await fetch(`/api/agents/${mintTarget.id}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jti: minted.jti,
          sessionId: minted.sessionId,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(extractError(data, "Could not revoke the token."));
      }
      setMinted((prev) => (prev ? { ...prev, revoked: true } : prev));
      setSuccess(
        `Token ${minted.jti.slice(0, 8)}… revoked. Its session is now marked BLOCKED.`
      );
    } catch (err) {
      setMintError(err?.message || "Could not revoke the token.");
    } finally {
      setRevokingMinted(false);
    }
  }

  function openRevoke(agent) {
    setRevokeTarget(agent);
    setRevokeJti("");
    setRevokeSessionId("");
    setRevokeError("");
  }

  async function handleRevokeSubmit(event) {
    event.preventDefault();
    setRevokeError("");
    if (!revokeTarget) return;
    if (revokeJti.trim().length < 8) {
      setRevokeError("Paste the full token ID (jti) you want to revoke.");
      return;
    }

    setRevokeBusy(true);
    try {
      const response = await fetch(`/api/agents/${revokeTarget.id}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jti: revokeJti.trim(),
          sessionId: revokeSessionId.trim() || undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(extractError(data, "Could not revoke the token."));
      }
      setSuccess(
        `Token revoked. ${data.sessionRevoked ? "Its trajectory session was also marked BLOCKED." : "Future inspect calls with this jti will be rejected."}`
      );
      setRevokeTarget(null);
    } catch (err) {
      setRevokeError(err?.message || "Could not revoke the token.");
    } finally {
      setRevokeBusy(false);
    }
  }

  const availableCreateTools = [
    ...TOOL_PRESETS,
    ...selectedTools.filter((tool) => !TOOL_PRESETS.includes(tool)),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="aw-eyebrow">Agents</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Agents &amp; capability tokens</h1>
          <p className="mt-1.5 max-w-2xl text-sm" style={{ color: "var(--muted)" }}>
            Each agent gets a one-time HMAC signing secret and a tool allowlist.
            Mint short-lived, session-scoped capability JWTs for every task.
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
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              setFormError("");
            }}
            className="aw-btn aw-btn-primary aw-btn-sm"
          >
            <Plus size={15} />
            New agent
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={handleRetry} />}
      {success && (
        <div className="aw-notice aw-fade-up" role="status">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" style={{ color: "var(--ok)" }} />
          <div className="flex-1">{success}</div>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="text-xs font-semibold underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {createOpen && (
        <section className="aw-card aw-card-raised aw-fade-up p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Create a new agent</h2>
              <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
                You will see its HMAC signing secret exactly once. Only a SHA-256
                hash is stored in MongoDB.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setFormError("");
              }}
              className="aw-btn aw-btn-ghost aw-btn-sm"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleCreate} className="mt-5 space-y-5" noValidate>
            {formError && (
              <ErrorBanner message={formError} onDismiss={() => setFormError("")} />
            )}

            <div>
              <label htmlFor="agent-name" className="aw-label">
                Agent name
              </label>
              <input
                id="agent-name"
                className="aw-input"
                placeholder="e.g. Research Copilot"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                autoComplete="off"
              />
            </div>

            <div>
              <span className="aw-label">
                Allowed tools{" "}
                <span style={{ color: "var(--muted)", fontWeight: 400 }}>
                  ({selectedTools.length} selected)
                </span>
              </span>
              <div className="flex flex-wrap gap-2">
                {availableCreateTools.map((tool) => {
                  const active = selectedTools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => toggleSelectedTool(tool)}
                      aria-pressed={active}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent)",
                              borderColor: "var(--accent)",
                            }
                          : {
                              backgroundColor: "var(--surface-2)",
                              color: "var(--ink-soft)",
                              borderColor: "var(--line)",
                            }
                      }
                    >
                      {active && <Check size={13} strokeWidth={2.8} />}
                      <span className="aw-mono">{tool}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  className="aw-input"
                  placeholder="Add a custom tool name, e.g. crm_lookup"
                  value={customTool}
                  onChange={(event) => setCustomTool(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCustomTool();
                    }
                  }}
                  maxLength={64}
                />
                <button
                  type="button"
                  onClick={addCustomTool}
                  className="aw-btn aw-btn-secondary shrink-0"
                >
                  <Plus size={15} />
                  Add tool
                </button>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  setFormError("");
                }}
                className="aw-btn aw-btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" disabled={creating} className="aw-btn aw-btn-primary">
                {creating ? (
                  <Loader2 size={15} className="aw-spin" />
                ) : (
                  <ShieldCheck size={15} />
                )}
                {creating ? "Creating…" : "Create agent & reveal secret"}
              </button>
            </div>
          </form>
        </section>
      )}

      {loading && agents.length === 0 ? (
        <ListSkeleton rows={3} />
      ) : agents.length === 0 ? (
        <div className="aw-card">
          <EmptyState
            icon={Bot}
            title="No agents yet"
            description="Create your first agent to get a one-time HMAC signing secret, define its allowed tools, and start minting scoped capability tokens."
            action={
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(true);
                  setFormError("");
                }}
                className="aw-btn aw-btn-primary"
              >
                <Plus size={15} />
                Create your first agent
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {agents.map((agent) => (
            <article key={agent.id} className="aw-card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    <Bot size={19} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold">{agent.name}</h2>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                      Created {formatRelative(agent.createdAt)} ·{" "}
                      {formatDateTime(agent.createdAt)}
                    </p>
                  </div>
                </div>
                <AgentStatusBadge status={agent.status} />
              </div>

              <div className="mt-4 flex-1">
                <p
                  className="text-[0.68rem] font-bold uppercase tracking-[0.1em]"
                  style={{ color: "var(--muted)" }}
                >
                  Allowed tools
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {agent.allowedTools.map((tool) => (
                    <span key={tool} className="aw-chip">
                      {tool}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="mt-5 flex flex-wrap gap-2 border-t pt-4"
                style={{ borderColor: "var(--line)" }}
              >
                <button
                  type="button"
                  onClick={() => openMint(agent)}
                  disabled={agent.status !== "ACTIVE"}
                  className="aw-btn aw-btn-soft aw-btn-sm"
                >
                  <KeyRound size={14} />
                  Mint capability token
                </button>
                <button
                  type="button"
                  onClick={() => openRevoke(agent)}
                  className="aw-btn aw-btn-ghost aw-btn-sm"
                >
                  <Ban size={14} />
                  Revoke by JTI
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="aw-card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: "var(--info-soft)", color: "var(--info)" }}
          >
            <Terminal size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold">Connecting an agent</h2>
            <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
              Send raw JSON to{" "}
              <span className="aw-mono text-xs">POST /api/v1/inspect</span> with a
              capability JWT in the Authorization header and an HMAC-SHA256
              signature of{" "}
              <span className="aw-mono text-xs">
                {"`${timestamp}.${sequenceNumber}.${rawBody}`"}
              </span>
              . Timestamps must be within ±30 seconds and sequence numbers must
              strictly increase per session.
            </p>
            <pre className="aw-code aw-scroll mt-3 overflow-x-auto text-[0.7rem]">
{`POST /api/v1/inspect
Authorization: Bearer <capability_jwt>
x-agentwatch-signature: <hmac_sha256_hex>
Content-Type: application/json

{
  "agentId": "<agent id>",
  "sessionId": "session-123",
  "sequenceNumber": 1,
  "timestamp": 1760000000000,
  "toolName": "http_post",
  "provenance": "UNTRUSTED_EXTERNAL",
  "payload": { "url": "https://example.com", "note": "..." }
}`}
            </pre>
          </div>
        </div>
      </section>

      {/* One-time signing secret modal */}
      <Modal
        open={Boolean(secretModal)}
        onClose={() => setSecretModal(null)}
        title="Save your signing secret"
        subtitle={secretModal ? `Agent: ${secretModal.agent.name}` : ""}
      >
        {secretModal && (
          <div className="space-y-4">
            <div className="aw-notice">
              <ShieldAlert size={16} className="mt-0.5 shrink-0" />
              <div>
                {secretModal.warning ||
                  "This HMAC signing secret is shown once. Store it in your secret manager."}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="aw-label">HMAC signing secret</span>
                <CopyButton value={secretModal.signingSecret} label="Copy secret" />
              </div>
              <pre className="aw-code whitespace-pre-wrap break-all">
                {secretModal.signingSecret}
              </pre>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
              Sign each request body with{" "}
              <span className="aw-mono">
                {"HMAC-SHA256(secret, `${timestamp}.${sequenceNumber}.${rawBody}`)"}
              </span>{" "}
              and send the hex digest in{" "}
              <span className="aw-mono">x-agentwatch-signature</span>.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSecretModal(null)}
                className="aw-btn aw-btn-primary"
              >
                I have saved it
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Mint capability token modal */}
      <Modal
        open={Boolean(mintTarget)}
        onClose={closeMint}
        title={mintTarget ? `Mint capability token — ${mintTarget.name}` : "Mint capability token"}
        subtitle="Short-lived HS256 JWT scoped to one agent, one session, and a subset of allowed tools."
        maxWidth="max-w-xl"
      >
        {mintTarget && !minted && (
          <form onSubmit={handleMint} className="space-y-4" noValidate>
            {mintError && (
              <ErrorBanner message={mintError} onDismiss={() => setMintError("")} />
            )}

            <div>
              <label htmlFor="mint-session" className="aw-label">
                Session ID
              </label>
              <input
                id="mint-session"
                className="aw-input aw-mono text-xs"
                value={mintSessionId}
                onChange={(event) => setMintSessionId(event.target.value)}
                maxLength={128}
              />
              <p className="mt-1 text-[0.7rem]" style={{ color: "var(--muted)" }}>
                Telemetry must use this exact session ID. Each session keeps its own
                taint level and hash chain.
              </p>
            </div>

            <div>
              <label htmlFor="mint-ttl" className="aw-label">
                Token lifetime
              </label>
              <select
                id="mint-ttl"
                className="aw-input"
                value={mintTtl}
                onChange={(event) => setMintTtl(Number(event.target.value))}
              >
                <option value={300}>5 minutes</option>
                <option value={600}>10 minutes</option>
                <option value={1800}>30 minutes</option>
                <option value={3600}>1 hour</option>
              </select>
            </div>

            <div>
              <span className="aw-label">Scoped tools</span>
              <div className="flex flex-wrap gap-2">
                {mintTarget.allowedTools.map((tool) => {
                  const active = mintTools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => toggleMintTool(tool)}
                      aria-pressed={active}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent)",
                              borderColor: "var(--accent)",
                            }
                          : {
                              backgroundColor: "var(--surface-2)",
                              color: "var(--ink-soft)",
                              borderColor: "var(--line)",
                            }
                      }
                    >
                      {active && <Check size={13} strokeWidth={2.8} />}
                      <span className="aw-mono">{tool}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={closeMint} className="aw-btn aw-btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={minting} className="aw-btn aw-btn-primary">
                {minting ? (
                  <Loader2 size={15} className="aw-spin" />
                ) : (
                  <KeyRound size={15} />
                )}
                {minting ? "Minting…" : "Mint capability token"}
              </button>
            </div>
          </form>
        )}

        {minted && (
          <div className="space-y-4">
            {mintError && (
              <ErrorBanner message={mintError} onDismiss={() => setMintError("")} />
            )}
            <div className="aw-notice">
              <Info size={16} className="mt-0.5 shrink-0" />
              <div>
                Copy this capability JWT now. It is stateless and will not be
                shown again. Pair it with the agent&apos;s HMAC signing secret on{" "}
                <span className="aw-mono">/api/v1/inspect</span>.
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="aw-label">Capability JWT</span>
                <CopyButton value={minted.token} label="Copy token" />
              </div>
              <pre className="aw-code max-h-44 overflow-auto whitespace-pre-wrap break-all">
                {minted.token}
              </pre>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="aw-card-soft p-3">
                <dt style={{ color: "var(--muted)" }}>Token ID (jti)</dt>
                <dd className="aw-mono mt-1 break-all">{minted.jti}</dd>
              </div>
              <div className="aw-card-soft p-3">
                <dt style={{ color: "var(--muted)" }}>Expires</dt>
                <dd className="mt-1 font-semibold">{formatDateTime(minted.expiresAt)}</dd>
              </div>
              <div className="aw-card-soft p-3">
                <dt style={{ color: "var(--muted)" }}>Session ID</dt>
                <dd className="aw-mono mt-1 break-all">{minted.sessionId}</dd>
              </div>
              <div className="aw-card-soft p-3">
                <dt style={{ color: "var(--muted)" }}>Scoped tools</dt>
                <dd className="mt-1 leading-relaxed">{minted.allowedTools.join(", ")}</dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={handleRevokeMinted}
                disabled={revokingMinted || minted.revoked}
                className="aw-btn aw-btn-danger"
              >
                {minted.revoked ? (
                  <CheckCircle2 size={15} />
                ) : revokingMinted ? (
                  <Loader2 size={15} className="aw-spin" />
                ) : (
                  <Ban size={15} />
                )}
                {minted.revoked
                  ? "Token revoked"
                  : revokingMinted
                    ? "Revoking…"
                    : "Revoke this token & session"}
              </button>
              <button type="button" onClick={closeMint} className="aw-btn aw-btn-secondary">
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Revoke by JTI modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={revokeTarget ? `Revoke token — ${revokeTarget.name}` : "Revoke token"}
        subtitle="Add a token ID (jti) to the revocation list so the pipeline rejects it immediately."
      >
        {revokeTarget && (
          <form onSubmit={handleRevokeSubmit} className="space-y-4" noValidate>
            {revokeError && (
              <ErrorBanner message={revokeError} onDismiss={() => setRevokeError("")} />
            )}
            <div>
              <label htmlFor="revoke-jti" className="aw-label">
                Token ID (jti)
              </label>
              <input
                id="revoke-jti"
                className="aw-input aw-mono text-xs"
                placeholder="Paste the jti from a minted token"
                value={revokeJti}
                onChange={(event) => setRevokeJti(event.target.value)}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="revoke-session" className="aw-label">
                Session ID{" "}
                <span style={{ color: "var(--muted)", fontWeight: 400 }}>
                  (optional — marks the trajectory BLOCKED)
                </span>
              </label>
              <input
                id="revoke-session"
                className="aw-input aw-mono text-xs"
                placeholder="session-…"
                value={revokeSessionId}
                onChange={(event) => setRevokeSessionId(event.target.value)}
                maxLength={128}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="aw-btn aw-btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" disabled={revokeBusy} className="aw-btn aw-btn-danger">
                {revokeBusy ? (
                  <Loader2 size={15} className="aw-spin" />
                ) : (
                  <Ban size={15} />
                )}
                {revokeBusy ? "Revoking…" : "Revoke token"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
