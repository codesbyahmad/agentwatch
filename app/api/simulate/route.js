import crypto from "crypto";
import { connectDB } from "@/lib/db.js";
import {
  HttpError,
  ok,
  parseWith,
  readJson,
  requireUser,
  withRoute,
} from "@/lib/api.js";
import { SimulateSchema } from "@/lib/apiSchemas.js";
import { deriveAgentSigningSecret } from "@/lib/agentSecrets.js";
import { ensureDemoAgent } from "@/lib/demoAgent.js";
import { computeHmacSignature } from "@/lib/hmacAuth.js";
import {
  getDailyUsage,
  processInspectionRequest,
} from "@/lib/inspector.js";
import { issueCapabilityToken } from "@/lib/policyEngine.js";
import { getSimulation } from "@/lib/simulations.js";

export const POST = withRoute(async (request) => {
  const user = await requireUser();
  const { scenario } = parseWith(SimulateSchema, await readJson(request));

  const simulation = getSimulation(scenario);
  if (!simulation) {
    throw new HttpError(404, "Unknown simulation scenario.");
  }

  await connectDB();

  const agent = await ensureDemoAgent(user.id);
  const usage = await getDailyUsage(user.id);

  if (usage.remaining < simulation.events.length) {
    throw new HttpError(
      429,
      `This simulation needs ${simulation.events.length} inspections, but only ${usage.remaining} of your ${usage.limit} daily inspections remain.`
    );
  }

  const sessionId = `sim-${scenario}-${crypto.randomUUID()}`;
  const { token } = await issueCapabilityToken({
    agentId: agent._id,
    sessionId,
    allowedTools: agent.allowedTools,
    ttlSeconds: 300,
  });
  const signingSecret = deriveAgentSigningSecret(agent._id);

  const results = [];
  for (let index = 0; index < simulation.events.length; index += 1) {
    const step = simulation.events[index];
    const body = {
      agentId: String(agent._id),
      sessionId,
      sequenceNumber: index + 1,
      timestamp: Date.now(),
      toolName: step.toolName,
      provenance: step.provenance,
      payload: step.payload,
    };
    const rawBody = JSON.stringify(body);
    const signature = computeHmacSignature(
      signingSecret,
      body.timestamp,
      body.sequenceNumber,
      rawBody
    );

    // Same hardened pipeline, no bypass: valid capability token + HMAC.
    const result = await processInspectionRequest({
      rawBody,
      signature,
      capabilityToken: token,
    });
    results.push(result);
  }

  const summary = results.reduce(
    (acc, item) => {
      acc.total += 1;
      if (item.decision === "ALLOW") acc.allowed += 1;
      if (item.decision === "FLAG") acc.flagged += 1;
      if (item.decision === "BLOCKED") acc.blocked += 1;
      acc.maxRisk = Math.max(acc.maxRisk, item.riskScore);
      return acc;
    },
    { total: 0, allowed: 0, flagged: 0, blocked: 0, maxRisk: 0 }
  );

  return ok({
    scenario,
    label: simulation.label,
    description: simulation.description,
    agent: { id: String(agent._id), name: agent.name },
    sessionId,
    summary,
    events: results,
  });
});
