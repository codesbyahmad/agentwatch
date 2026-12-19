import { ATTACK_TYPE_HEADLINES } from "@/lib/constants.js";

const TOOL_LABELS = {
  search_docs: "Search docs",
  summarize_text: "Summarize text",
  create_report: "Create report",
  read_webpage: "Read webpage",
  fetch_page: "Fetch page",
  http_post: "HTTP post",
  send_email: "Send email",
  send_slack: "Send Slack",
  db_write: "Database write",
  write_file: "Write file",
};

export function formatToolLabel(tool) {
  const raw = String(tool || "").trim();
  if (!raw) return "";
  if (TOOL_LABELS[raw]) return TOOL_LABELS[raw];
  const spaced = raw.replace(/[_-]+/g, " ").trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : raw;
}

export function riskSeverity(score) {
  const value = Number(score) || 0;
  if (value >= 70) return { label: "Critical", tone: "danger" };
  if (value >= 40) return { label: "Medium", tone: "warn" };
  return { label: "Low", tone: "ok" };
}

export function eventHeadline(event) {
  if (!event) return "";
  const attackType = event.attackType || "NONE";
  if (!attackType || attackType === "NONE") {
    if (event.decision === "ALLOW") return ATTACK_TYPE_HEADLINES.NONE;
    return event.decision === "FLAG" ? "Needs review" : "Blocked by policy";
  }
  return (
    ATTACK_TYPE_HEADLINES[attackType] ||
    (event.decision === "ALLOW" ? "Checked" : "Risk detected")
  );
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShortTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelative(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diffSeconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 45) return "just now";
  if (diffSeconds < 3600) return `${Math.max(1, Math.round(diffSeconds / 60))}m ago`;
  if (diffSeconds < 86400) return `${Math.round(diffSeconds / 3600)}h ago`;
  if (diffSeconds < 86400 * 7) return `${Math.round(diffSeconds / 86400)}d ago`;
  return formatShortTime(value);
}

export function formatNumber(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  return `${Math.round(Number(value) * 100)}%`;
}

export function truncateHash(hash, head = 10, tail = 6) {
  if (!hash) return "—";
  const text = String(hash);
  if (text.length <= head + tail + 1) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export function prettyJson(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function generateSessionId(prefix = "session") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
