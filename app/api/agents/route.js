import mongoose from "mongoose";
import { connectDB } from "@/lib/db.js";
import {
  ok,
  parseWith,
  readJson,
  requireUser,
  withRoute,
} from "@/lib/api.js";
import { deriveAgentSigningSecret, hashSecret } from "@/lib/agentSecrets.js";
import { CreateAgentSchema } from "@/lib/validators.js";
import Agent from "@/models/Agent.js";

export const dynamic = "force-dynamic";

export const GET = withRoute(async () => {
  const user = await requireUser();
  await connectDB();

  const agents = await Agent.find({ userId: user.id })
    .sort({ createdAt: -1 })
    .select("name allowedTools status createdAt")
    .lean();

  return ok({
    agents: agents.map((agent) => ({
      id: String(agent._id),
      name: agent.name,
      allowedTools: agent.allowedTools,
      status: agent.status,
      createdAt: agent.createdAt,
    })),
  });
});

export const POST = withRoute(async (request) => {
  const user = await requireUser();
  const body = parseWith(CreateAgentSchema, await readJson(request));

  await connectDB();

  const agentId = new mongoose.Types.ObjectId();
  const signingSecret = deriveAgentSigningSecret(agentId);

  const agent = await Agent.create({
    _id: agentId,
    userId: user.id,
    name: body.name,
    allowedTools: body.allowedTools,
    hmacSecretHash: hashSecret(signingSecret),
  });

  return ok(
    {
      agent: {
        id: String(agent._id),
        name: agent.name,
        allowedTools: agent.allowedTools,
        status: agent.status,
        createdAt: agent.createdAt,
      },
      signingSecret,
      warning:
        "Copy this HMAC signing secret now. It is shown once and only its hash is stored.",
    },
    201
  );
});
