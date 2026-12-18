import mongoose from "mongoose";
import Agent from "../models/Agent.js";
import { deriveAgentSigningSecret, hashSecret } from "./agentSecrets.js";

export const DEMO_AGENT_NAME = "AgentWatch Demo Agent";

export const DEMO_ALLOWED_TOOLS = [
  "search_docs",
  "summarize_text",
  "create_report",
  "read_webpage",
  "fetch_page",
  "http_post",
  "send_email",
];

/**
 * Returns (or lazily creates) a real agent owned by the user for the
 * 1-click attack simulator. Simulated traffic still gets a scoped capability
 * token and a valid HMAC signature, so the normal pipeline applies.
 */
export async function ensureDemoAgent(userId) {
  let agent = await Agent.findOne({
    userId,
    name: DEMO_AGENT_NAME,
    status: "ACTIVE",
  });

  if (agent) return agent;

  const _id = new mongoose.Types.ObjectId();
  const secret = deriveAgentSigningSecret(_id);

  agent = await Agent.create({
    _id,
    userId,
    name: DEMO_AGENT_NAME,
    allowedTools: DEMO_ALLOWED_TOOLS,
    hmacSecretHash: hashSecret(secret),
  });

  return agent;
}
