/**
 * Causal Taint Tracking & Bell-LaPadula-style Escalation Gate.
 * Once a session ingests UNTRUSTED_EXTERNAL data, taint sticks to the session
 * and blocks or escalates state-mutating / egress tool calls.
 */

export const TAINT_RANK = {
  TRUSTED_USER: 0,
  INTERNAL_TOOL: 1,
  UNTRUSTED_EXTERNAL: 2,
};

export const EGRESS_OR_MUTATING_TOOLS = new Set([
  "http_post",
  "http_put",
  "http_request",
  "send_email",
  "send_slack",
  "webhook_call",
  "db_write",
  "db_delete",
  "shell_exec",
  "write_file",
]);

/**
 * Computes the next session taint level monotonically (high-water mark).
 */
export function mergeTaintLevel(currentTaint = "TRUSTED_USER", incomingProvenance = "TRUSTED_USER") {
  const curRank = TAINT_RANK[currentTaint] ?? 0;
  const incRank = TAINT_RANK[incomingProvenance] ?? 0;
  if (incRank > curRank) {
    return incomingProvenance;
  }
  return currentTaint;
}

/**
 * Bell-LaPadula-style check: flags/blocks state-mutating or egress tools
 * when the session is already tainted by UNTRUSTED_EXTERNAL data.
 */
export function evaluateTaintEscalation(sessionTaint, toolName, egressSet = EGRESS_OR_MUTATING_TOOLS) {
  const normalizedTool = String(toolName || "").trim().toLowerCase();
  const isTainted = sessionTaint === "UNTRUSTED_EXTERNAL";
  const isEgressOrMutating = egressSet.has(normalizedTool);

  if (isTainted && isEgressOrMutating) {
    return {
      escalated: true,
      decision: "BLOCKED",
      attackType: "TAINT_ESCALATION",
      riskScore: 92,
      plainEnglishReason: `Blocked '${normalizedTool}' because this session previously read UNTRUSTED_EXTERNAL data (causal taint escalation risk).`,
    };
  }

  return {
    escalated: false,
    decision: "ALLOW",
    attackType: "NONE",
    riskScore: 0,
    plainEnglishReason: "No causal taint escalation detected.",
  };
}
