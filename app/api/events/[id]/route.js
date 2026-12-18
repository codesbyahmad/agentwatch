import { connectDB } from "@/lib/db.js";
import {
  HttpError,
  assertObjectId,
  ok,
  requireUser,
  withRoute,
} from "@/lib/api.js";
import {
  computeChainedEventHash,
  getGenesisHash,
} from "@/lib/hmacAuth.js";
import Event from "@/models/Event.js";
import Feedback from "@/models/Feedback.js";
import Trajectory from "@/models/Trajectory.js";

export const dynamic = "force-dynamic";

export const GET = withRoute(async (request, context) => {
  const user = await requireUser();
  const { id } = await context.params;
  assertObjectId(id, "event id");

  await connectDB();

  const event = await Event.findOne({ _id: id, userId: user.id })
    .populate("agentId", "name status")
    .lean();

  if (!event) {
    throw new HttpError(404, "Event not found.");
  }

  const recomputedHash = computeChainedEventHash(event.prevEventHash, event);
  const hashValid = recomputedHash === event.currentEventHash;

  let linkValid = true;
  let previousRecordedHash = null;
  if (event.sequenceNumber > 1) {
    const previous = await Event.findOne({
      trajectoryId: event.trajectoryId,
      sequenceNumber: event.sequenceNumber - 1,
    })
      .select("currentEventHash")
      .lean();
    previousRecordedHash = previous?.currentEventHash || null;
    linkValid = Boolean(
      previous && previous.currentEventHash === event.prevEventHash
    );
  } else {
    linkValid = event.prevEventHash === getGenesisHash();
  }

  const [trajectory, feedback] = await Promise.all([
    Trajectory.findById(event.trajectoryId)
      .select("sessionId taintLevel status riskPeak lastSequence")
      .lean(),
    Feedback.findOne({ eventId: event._id, userId: user.id })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const { _id, agentId: populatedAgent, trajectoryId, ...rest } = event;
  delete rest.userId;

  return ok({
    event: {
      id: String(_id),
      trajectoryId: String(trajectoryId),
      agentId: populatedAgent?._id ? String(populatedAgent._id) : null,
      agentName: populatedAgent?.name || "Unknown agent",
      ...rest,
    },
    integrity: {
      hashValid,
      linkValid,
      valid: hashValid && linkValid,
      recomputedHash,
      storedHash: event.currentEventHash,
      prevEventHash: event.prevEventHash,
      previousRecordedHash,
    },
    trajectory: trajectory
      ? {
          sessionId: trajectory.sessionId,
          taintLevel: trajectory.taintLevel,
          status: trajectory.status,
          riskPeak: trajectory.riskPeak,
          lastSequence: trajectory.lastSequence,
        }
      : null,
    feedback: feedback
      ? {
          id: String(feedback._id),
          wasAccurate: feedback.wasAccurate,
          note: feedback.note || "",
          createdAt: feedback.createdAt,
        }
      : null,
  });
});
