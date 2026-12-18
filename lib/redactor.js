/**
 * Pre-execution secret & PII redaction middleware.
 * Masks API keys, Bearer tokens, AWS keys, passwords, emails, and high-entropy
 * secret-like strings before MongoDB persistence or external LLM judge calls.
 */

const SECRET_PATTERNS = [
  { name: "BEARER_TOKEN", regex: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: "Bearer [REDACTED_TOKEN]" },
  { name: "OPENAI_OR_API_KEY", regex: /\b(sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z\-_]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g, replacement: "[REDACTED_API_KEY]" },
  { name: "AWS_ACCESS_KEY", regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, replacement: "[REDACTED_AWS_KEY]" },
  { name: "JWT_TOKEN", regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replacement: "[REDACTED_JWT]" },
  { name: "SENSITIVE_KV", regex: /((?:password|passwd|secret|api_?key|token|private_?key)\s*[:=]\s*["']?)([^"'\s,;}{]+)/gi, replacement: "$1[REDACTED_SECRET]" },
  { name: "EMAIL_PII", regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: "[REDACTED_EMAIL]" },
];

const SENSITIVE_KEY_NAMES = /^(password|passwd|secret|token|apiKey|api_key|authorization|auth|privateKey|private_key|credentials)$/i;

/**
 * Computes Shannon entropy of a string to catch unrecognized secret tokens.
 */
function shannonEntropy(str) {
  if (!str || str.length < 20) return 0;
  const freq = new Map();
  for (const ch of str) {
    freq.set(ch, (freq.get(ch) || 0) + 1);
  }
  let entropy = 0;
  for (const count of freq.values()) {
    const p = count / str.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/**
 * Masks high-entropy contiguous tokens (>= 24 chars, no spaces, entropy >= 4.2).
 */
function redactHighEntropyTokens(text) {
  return text.replace(/\b[A-Za-z0-9+/=_-]{24,}\b/g, (token) => {
    if (token.startsWith("[REDACTED")) return token;
    return shannonEntropy(token) >= 4.2 ? "[REDACTED_HIGH_ENTROPY]" : token;
  });
}

export function redactString(input) {
  if (typeof input !== "string") return input;
  let out = input;
  for (const { regex, replacement } of SECRET_PATTERNS) {
    out = out.replace(regex, replacement);
  }
  return redactHighEntropyTokens(out);
}

/**
 * Recursively redacts secrets and PII from objects and arrays without mutating input.
 */
export function redactPayload(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) {
    return value;
  }
  if (typeof value === "string") {
    return redactString(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactPayload(item, depth + 1));
  }
  if (typeof value === "object") {
    const sanitized = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_NAMES.test(key)) {
        sanitized[key] = "[REDACTED_KEY_VALUE]";
      } else {
        sanitized[key] = redactPayload(val, depth + 1);
      }
    }
    return sanitized;
  }
  return value;
}
