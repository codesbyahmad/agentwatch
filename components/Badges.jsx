import { AlertTriangle, CheckCircle2, ShieldX } from "lucide-react";
import { ATTACK_TYPE_LABELS } from "@/lib/constants.js";
import { riskSeverity } from "./format";

const DECISION_META = {
  ALLOW: { label: "ALLOWED", className: "aw-badge-allow", Icon: CheckCircle2 },
  FLAG: { label: "FLAGGED", className: "aw-badge-flag", Icon: AlertTriangle },
  BLOCKED: { label: "BLOCKED", className: "aw-badge-blocked", Icon: ShieldX },
};

export function DecisionBadge({ decision, className = "" }) {
  const meta = DECISION_META[decision] || {
    label: decision || "UNKNOWN",
    className: "aw-badge-neutral",
    Icon: AlertTriangle,
  };
  const Icon = meta.Icon;
  return (
    <span className={`aw-badge ${meta.className} ${className}`}>
      <Icon size={12} strokeWidth={2.6} />
      {meta.label}
    </span>
  );
}

const RISK_CLASS = {
  danger: "aw-badge-blocked",
  warn: "aw-badge-flag",
  ok: "aw-badge-allow",
};

export function RiskBadge({ score, className = "" }) {
  const value = Number(score) || 0;
  const severity = riskSeverity(value);
  return (
    <span
      className={`aw-badge ${RISK_CLASS[severity.tone] || "aw-badge-neutral"} ${className}`}
    >
      {severity.label} · {value}
    </span>
  );
}

const HOT_ATTACKS = new Set([
  "DATA_EXFILTRATION",
  "TAINT_ESCALATION",
  "PROMPT_INJECTION",
  "INSPECTION_FAILURE",
]);

export function AttackTypeBadge({ attackType }) {
  if (!attackType || attackType === "NONE") {
    return <span className="aw-badge aw-badge-neutral">No threat</span>;
  }
  const className = HOT_ATTACKS.has(attackType) ? "aw-badge-blocked" : "aw-badge-flag";
  return (
    <span className={`aw-badge ${className}`}>
      {ATTACK_TYPE_LABELS[attackType] || attackType}
    </span>
  );
}

const AGENT_STATUS_META = {
  ACTIVE: { label: "Active", className: "aw-badge-allow" },
  PAUSED: { label: "Paused", className: "aw-badge-flag" },
  REVOKED: { label: "Revoked", className: "aw-badge-blocked" },
};

export function AgentStatusBadge({ status }) {
  const meta = AGENT_STATUS_META[status] || {
    label: status || "Unknown",
    className: "aw-badge-neutral",
  };
  return <span className={`aw-badge ${meta.className}`}>{meta.label}</span>;
}

const TAINT_META = {
  TRUSTED_USER: { label: "Trusted", className: "aw-badge-allow" },
  INTERNAL_TOOL: { label: "Internal", className: "aw-badge-info" },
  UNTRUSTED_EXTERNAL: { label: "Tainted", className: "aw-badge-blocked" },
};

export function TaintBadge({ level }) {
  const meta = TAINT_META[level] || {
    label: level || "Unknown",
    className: "aw-badge-neutral",
  };
  return <span className={`aw-badge ${meta.className}`}>{meta.label}</span>;
}
