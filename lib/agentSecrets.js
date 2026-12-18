import crypto from "crypto";

/**
 * Derives a stable per-agent HMAC signing secret from the server master key.
 * Only a SHA-256 hash of the derived secret is stored in MongoDB; the raw
 * secret is shown to the user exactly once at agent creation time.
 */
export function deriveAgentSigningSecret(agentId) {
  const master = process.env.HMAC_SIGNING_SECRET;
  if (!master) {
    throw new Error("Missing HMAC_SIGNING_SECRET environment variable");
  }
  return crypto
    .createHmac("sha256", master)
    .update(`agentwatch:agent:${String(agentId)}`)
    .digest("hex");
}

export function hashSecret(secret) {
  return crypto.createHash("sha256").update(String(secret)).digest("hex");
}
