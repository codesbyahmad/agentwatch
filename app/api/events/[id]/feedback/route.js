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
import { FeedbackSchema } from "@/lib/validators.js";
import Event from "@/models/Event.js";
import Feedback from "@/models/Feedback.js";

export const POST = withRoute(async (request, context) => {
  const user = await requireUser();
  const { id } = await context.params;
  assertObjectId(id, "event id");

  const rawBody = await readJson(request);
  const body = parseWith(FeedbackSchema, { ...rawBody, eventId: id });

  await connectDB();

  const event = await Event.findOne({ _id: body.eventId, userId: user.id })
    .select("_id")
    .lean();
  if (!event) {
    throw new HttpError(404, "Event not found.");
  }

  const feedback = await Feedback.findOneAndUpdate(
    { eventId: event._id, userId: user.id },
    {
      $set: {
        wasAccurate: body.wasAccurate,
        note: body.note || "",
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return ok({
    feedback: {
      id: String(feedback._id),
      eventId: String(feedback.eventId),
      wasAccurate: feedback.wasAccurate,
      note: feedback.note || "",
      createdAt: feedback.createdAt,
    },
  });
});
