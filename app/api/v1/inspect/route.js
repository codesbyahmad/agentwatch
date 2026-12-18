import { HttpError, ok, withRoute } from "@/lib/api.js";
import { processInspectionRequest } from "@/lib/inspector.js";

const MAX_BODY_BYTES = 100_000;

export const POST = withRoute(async (request) => {
  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    throw new HttpError(413, "Telemetry payload is too large.");
  }

  const authHeader = request.headers.get("authorization") || "";
  const capabilityToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const signature = request.headers.get("x-agentwatch-signature");

  const result = await processInspectionRequest({
    rawBody,
    signature,
    capabilityToken,
  });

  return ok(result);
});
