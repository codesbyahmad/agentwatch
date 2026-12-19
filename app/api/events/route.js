import { connectDB } from "@/lib/db.js";
import {
  ok,
  parseWith,
  requireUser,
  validationError,
  withRoute,
} from "@/lib/api.js";
import { EventsQuerySchema } from "@/lib/apiSchemas.js";
import {
  ATTACK_TYPE_HEADLINES,
  ATTACK_TYPE_LABELS,
  ATTACK_TYPES,
} from "@/lib/constants.js";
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
    // The UI shows plain-English threat labels, so map those labels (and
    // headlines) back to the stored attackType codes they describe.
    const matchedAttackTypes = ATTACK_TYPES.filter(
      (type) =>
        regex.test(ATTACK_TYPE_LABELS[type] || "") ||
        regex.test(ATTACK_TYPE_HEADLINES[type] || "")
    );
    // Tool names are stored as snake_case IDs (e.g. search_docs), so let a
    // search for "search docs" match them too.
    const toolRegex = new RegExp(
      search
        .trim()
        .split(/\s+/)
        .map(escapeRegex)
        .join("[\\s_-]+"),
      "i"
    );
    query.$or = [
      { toolName: toolRegex },
      { plainEnglishReason: regex },
      { attackType: regex },
    ];
    if (matchedAttackTypes.length > 0) {
      query.$or.push({ attackType: { $in: matchedAttackTypes } });
    }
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
