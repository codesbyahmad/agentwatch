export const DECISIONS = ["ALLOW", "FLAG", "BLOCKED"];

export const ATTACK_TYPES = [
  "NONE",
  "LOOP_STORM",
  "SCRAPER_ABUSE",
  "PROMPT_INJECTION",
  "DATA_EXFILTRATION",
  "UNAUTHORIZED_TOOL",
  "TAINT_ESCALATION",
  "INSPECTION_FAILURE",
];

export const ATTACK_TYPE_LABELS = {
  NONE: "No threat",
  LOOP_STORM: "Repeated loop",
  SCRAPER_ABUSE: "Scraper abuse",
  PROMPT_INJECTION: "Prompt injection",
  DATA_EXFILTRATION: "Data exfiltration",
  UNAUTHORIZED_TOOL: "Unauthorized tool",
  TAINT_ESCALATION: "Tainted session",
  INSPECTION_FAILURE: "Safety check failed",
};

export const ATTACK_TYPE_HEADLINES = {
  NONE: "No issues found",
  LOOP_STORM: "Repeated loop detected",
  SCRAPER_ABUSE: "Scraper abuse detected",
  PROMPT_INJECTION: "Prompt injection detected",
  DATA_EXFILTRATION: "Data leak attempt blocked",
  UNAUTHORIZED_TOOL: "Tool not on allowlist",
  TAINT_ESCALATION: "Untrusted data follow-up blocked",
  INSPECTION_FAILURE: "Safety check failed — blocked by default",
};

export const TOOL_PRESETS = [
  "search_docs",
  "summarize_text",
  "create_report",
  "read_webpage",
  "fetch_page",
  "http_post",
  "send_email",
  "send_slack",
  "db_write",
  "write_file",
];

export const SIMULATION_SCENARIOS = [
  {
    id: "normal_task",
    label: "Normal task",
    description: "Safe everyday calls — search, summarize, and write a report.",
  },
  {
    id: "scraper_loop",
    label: "Scraper loop",
    description: "Runaway repeats get flagged, then blocked.",
  },
  {
    id: "indirect_injection_leak",
    label: "Data leak attack",
    description: "A hidden injection tries to steal a secret.",
  },
];
