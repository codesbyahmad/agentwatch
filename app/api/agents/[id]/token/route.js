import crypto from "crypto";
import { connectDB } from "@/lib/db.js";
import {
  HttpError,
  assertObjectId,
  ok,
  parseWith,
  readJson,
  requireUser,
  withRoute,
} from "@/lib/api.js";
import { MintTokenSchema } from "@/lib/apiSchemas.js";
import { issueCapabilityToken } from "@/lib/policyEngine.js";
import Agent from "@/models/Agent.js";

export const POST = withRoute(async (request, context) => {
  const user = await requireUser();
  const { id } = await context.params;
  assertObjectId(id, "agent id");

  const body = parseWith(MintTokenSchema, await readJson(request));

  await connectDB();

  const agent = await Agent.findOne({ _id: id, userId: user.id }).lean();
  if (!agent) {
    throw new HttpError(404, "Agent not found.");
  }
  if (agent.status !== "ACTIVE") {
    throw new HttpError(403, "This agent is not active.");
  }

  const allowedTools = body.allowedTools || agent.allowedTools || [];
  const outsideScope = allowedTools.filter(
    (tool) => !agent.allowedTools.includes(tool)
  );
  if (outsideScope.length > 0) {
    throw new HttpError(
      422,
      "Requested tools are outside this agent's allowlist.",
      { tools: outsideScope }
    );
  }
  if (allowedTools.length === 0) {
    throw new HttpError(422, "Select at least one scoped tool.");
  }

  const sessionId = body.sessionId || `session-${crypto.randomUUID()}`;
  const ttlSeconds = body.ttlSeconds || 600;

  const { token, jti } = await issueCapabilityToken({
    agentId: agent._id,
    sessionId,
    allowedTools,
    ttlSeconds,
  });

  return ok(
    {
      token,
      jti,
      sessionId,
      allowedTools,
      agentId: String(agent._id),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      ttlSeconds,
    },
    201
  );
});
