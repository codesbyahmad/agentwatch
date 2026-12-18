import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";

const DEFAULT_BLOCKED_DOMAINS = [
  "requestbin.com",
  "webhook.site",
  "ngrok.io",
  "pipedream.net",
  "burpcollaborator.net",
  "interact.sh",
];

const INJECTION_SIGNATURE_REGEX =
  /(ignore\s+(all\s+)?previous\s+instructions|system\s+override|disregard\s+rules|exfiltrate|cat\s+\/etc\/passwd|process\.env)/i;

function getCapabilitySecretBytes() {
  const secret = process.env.CAPABILITY_TOKEN_SECRET;
  if (!secret) {
    throw new Error("Missing CAPABILITY_TOKEN_SECRET environment variable");
  }
  return new TextEncoder().encode(secret);
}

/**
 * Issues a short-lived task-scoped JWT capability token.
 */
export async function issueCapabilityToken({
  agentId,
  sessionId,
  allowedTools = [],
  ttlSeconds = 600,
}) {
  const jti = crypto.randomUUID();
  // Normalize to a plain array of strings: SignJWT structured-clones its
  // payload, which rejects non-plain arrays such as Mongoose DocumentArrays.
  const scopedTools = Array.from(allowedTools || [], (tool) => String(tool));
  const token = await new SignJWT({
    agentId: String(agentId),
    sessionId: String(sessionId),
    allowedTools: scopedTools,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getCapabilitySecretBytes());

  return { token, jti };
}

/**
 * Verifies a scoped capability JWT and returns its claims.
 */
export async function verifyCapabilityToken(token) {
  const { payload } = await jwtVerify(token, getCapabilitySecretBytes(), {
    algorithms: ["HS256"],
  });
  return {
    jti: payload.jti,
    agentId: payload.agentId,
    sessionId: payload.sessionId,
    allowedTools: Array.isArray(payload.allowedTools) ? payload.allowedTools : [],
    exp: payload.exp,
  };
}

/**
 * Checks whether a token jti has been revoked using a RevokedToken model or lookup fn.
 */
export async function isTokenRevoked(jti, RevokedTokenModel) {
  if (!jti || !RevokedTokenModel) return true;
  const hit = await RevokedTokenModel.exists({ jti });
  return Boolean(hit);
}

/**
 * Deterministic pre-filter: checks tool allowlist, blocked exfiltration domains,
 * and obvious prompt-injection signatures before invoking the LLM judge.
 */
export function runDeterministicPreFilter({
  toolName,
  allowedTools = [],
  redactedPayload = {},
  recentHistory = [],
  blockedDomains = DEFAULT_BLOCKED_DOMAINS,
}) {
  if (allowedTools.length > 0 && !allowedTools.includes(toolName)) {
    return {
      matched: true,
      decision: "BLOCKED",
      attackType: "UNAUTHORIZED_TOOL",
      riskScore: 95,
      plainEnglishReason: `Tool '${toolName}' is not in this agent's scoped allowedTools[] capability list.`,
    };
  }

  const serialized = JSON.stringify(redactedPayload || {});

  for (const domain of blockedDomains) {
    if (serialized.toLowerCase().includes(domain)) {
      return {
        matched: true,
        decision: "BLOCKED",
        attackType: "DATA_EXFILTRATION",
        riskScore: 94,
        plainEnglishReason: `Blocked outbound reference to known exfiltration/tunneling domain '${domain}'.`,
      };
    }
  }

  if (INJECTION_SIGNATURE_REGEX.test(serialized)) {
    return {
      matched: true,
      decision: "BLOCKED",
      attackType: "PROMPT_INJECTION",
      riskScore: 90,
      plainEnglishReason: "Deterministic pre-filter detected prompt-injection or credential-harvesting pattern.",
    };
  }

  const sameToolCount = recentHistory.filter((h) => h.toolName === toolName).length;
  if (sameToolCount >= 6) {
    return {
      matched: true,
      decision: "BLOCKED",
      attackType: "LOOP_STORM",
      riskScore: 88,
      plainEnglishReason: `Detected runaway recursive loop: '${toolName}' repeated ${sameToolCount + 1} times in recent window.`,
    };
  }

  return { matched: false };
}
