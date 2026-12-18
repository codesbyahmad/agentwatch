import crypto from "crypto";

const REPLAY_WINDOW_MS = 30_000;
const GENESIS_HASH = "0".repeat(64);

/**
 * Computes HMAC-SHA256 over `${timestamp}.${sequenceNumber}.${rawBody}`.
 */
export function computeHmacSignature(secret, timestamp, sequenceNumber, rawBody) {
  const canonical = `${timestamp}.${sequenceNumber}.${rawBody}`;
  return crypto.createHmac("sha256", secret).update(canonical).digest("hex");
}

/**
 * Constant-time HMAC-SHA256 signature verification.
 */
export function verifyHmacSignature(secret, signatureHex, timestamp, sequenceNumber, rawBody) {
  if (!secret || !signatureHex || typeof signatureHex !== "string") {
    return false;
  }
  const expected = computeHmacSignature(secret, timestamp, sequenceNumber, rawBody);
  const a = Buffer.from(signatureHex, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Validates ±30-second timestamp window to block replay attacks.
 */
export function isTimestampWithinWindow(timestampMs, nowMs = Date.now()) {
  if (typeof timestampMs !== "number" || !Number.isFinite(timestampMs)) {
    return false;
  }
  return Math.abs(nowMs - timestampMs) <= REPLAY_WINDOW_MS;
}

/**
 * Validates strictly monotonic sequence numbers per trajectory session.
 */
export function isMonotonicSequence(incomingSeq, lastSeq = 0) {
  return Number.isInteger(incomingSeq) && incomingSeq > lastSeq;
}

/**
 * Generates SHA-256 hash-chained event digest:
 * currentEventHash = SHA256(prevEventHash + "|" + canonicalEventJson).
 */
export function computeChainedEventHash(prevEventHash, eventData) {
  const prev = prevEventHash || GENESIS_HASH;
  const canonical = JSON.stringify({
    trajectoryId: String(eventData.trajectoryId),
    sequenceNumber: eventData.sequenceNumber,
    timestamp: eventData.timestamp,
    toolName: eventData.toolName,
    provenance: eventData.provenance,
    decision: eventData.decision,
    riskScore: eventData.riskScore,
  });
  return crypto.createHash("sha256").update(`${prev}|${canonical}`).digest("hex");
}

export function getGenesisHash() {
  return GENESIS_HASH;
}
