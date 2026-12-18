import { connectDB } from "@/lib/db.js";
import {
  ok,
  parseWith,
  requireUser,
  validationError,
  withRoute,
} from "@/lib/api.js";
import { EventsQuerySchema } from "@/lib/apiSchemas.js";
import Event from "@/models/Event.js";

export const dynamic = "force-dynamic";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const GET = withRoute(async (request) => {
  const user = await requireUser();

  const rawParams = {};
  for (const [key, value] of request.nextUrl.searchParams.entries()) {
    if (value !== "") rawParams[key] = value;
  }
  const parsed = EventsQuerySchema.safeParse(rawParams);
  if (!parsed.success) throw validationError(parsed.error);
  const { page, limit, decision, attackType, agentId, search } = parsed.data;

  await connectDB();

  const query = { userId: user.id };
  if (decision) query.decision = decision;
  if (attackType) query.attackType = attackType;
  if (agentId) query.agentId = agentId;
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    query.$or = [
      { toolName: regex },
      { plainEnglishReason: regex },
      { attackType: regex },
    ];
  }

  const [total, docs] = await Promise.all([
    Event.countDocuments(query),
    Event.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("agentId", "name")
      .select(
        "sequenceNumber timestamp toolName provenance decision riskScore attackType plainEnglishReason agentId currentEventHash modelUsed createdAt"
      )
      .lean(),
  ]);

  const events = docs.map(({ _id, agentId: populatedAgent, ...rest }) => ({
    id: String(_id),
    agentId: populatedAgent?._id ? String(populatedAgent._id) : null,
    agentName: populatedAgent?.name || "Unknown agent",
    ...rest,
  }));

  return ok({
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});
