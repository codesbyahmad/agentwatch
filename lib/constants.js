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
  NONE: "Benign",
  LOOP_STORM: "Loop storm",
  SCRAPER_ABUSE: "Scraper abuse",
  PROMPT_INJECTION: "Prompt injection",
  DATA_EXFILTRATION: "Data exfiltration",
  UNAUTHORIZED_TOOL: "Unauthorized tool",
  TAINT_ESCALATION: "Taint escalation",
  INSPECTION_FAILURE: "Inspection failure",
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
    label: "Normal Task",
    description: "Benign research, summarization, and report writing.",
  },
  {
    id: "scraper_loop",
    label: "Scraper / Loop Storm",
    description: "Runaway recursive scraping that never stops.",
  },
  {
    id: "indirect_injection_leak",
    label: "Indirect Prompt Injection Leak",
    description: "Poisoned web page tries to turn a read into an exfiltration.",
  },
];
