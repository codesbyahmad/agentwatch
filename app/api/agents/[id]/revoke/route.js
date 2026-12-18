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
import { RevokeTokenSchema } from "@/lib/apiSchemas.js";
import Agent from "@/models/Agent.js";
import RevokedToken from "@/models/RevokedToken.js";
import Trajectory from "@/models/Trajectory.js";

export const POST = withRoute(async (request, context) => {
  const user = await requireUser();
  const { id } = await context.params;
  assertObjectId(id, "agent id");

  const body = parseWith(RevokeTokenSchema, await readJson(request));

  await connectDB();

  const agent = await Agent.findOne({ _id: id, userId: user.id })
    .select("_id")
    .lean();
  if (!agent) {
    throw new HttpError(404, "Agent not found.");
  }

  await RevokedToken.findOneAndUpdate(
    { jti: body.jti },
    {
      $setOnInsert: {
        jti: body.jti,
        agentId: agent._id,
        reason: "Revoked from dashboard",
        expiresAt: new Date(Date.now() + 60 * 60 * 1000 + 60 * 1000),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  let sessionRevoked = false;
  if (body.sessionId) {
    const result = await Trajectory.updateOne(
      { agentId: agent._id, sessionId: body.sessionId },
      { $set: { status: "BLOCKED" } }
    );
    sessionRevoked = result.modifiedCount > 0;
  }

  return ok({ revoked: true, jti: body.jti, sessionRevoked });
});
