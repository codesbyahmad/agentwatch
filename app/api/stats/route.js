import mongoose from "mongoose";
import { connectDB } from "@/lib/db.js";
import { ok, requireUser, withRoute } from "@/lib/api.js";
import Agent from "@/models/Agent.js";
import Event from "@/models/Event.js";
import Feedback from "@/models/Feedback.js";
import Trajectory from "@/models/Trajectory.js";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 14;

export const GET = withRoute(async () => {
  const user = await requireUser();
  await connectDB();

  const userId = new mongoose.Types.ObjectId(user.id);

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (TREND_DAYS - 1));

  const agents = await Agent.find({ userId }).select("_id status").lean();
  const agentIds = agents.map((agent) => agent._id);

  const [
    total,
    blocked,
    flagged,
    allowed,
    activeTaintAlerts,
    feedbackDocs,
    trendRows,
    attackRows,
    recentDocs,
  ] = await Promise.all([
    Event.countDocuments({ userId: user.id }),
    Event.countDocuments({ userId: user.id, decision: "BLOCKED" }),
    Event.countDocuments({ userId: user.id, decision: "FLAG" }),
    Event.countDocuments({ userId: user.id, decision: "ALLOW" }),
    Trajectory.countDocuments({
      agentId: { $in: agentIds },
      taintLevel: "UNTRUSTED_EXTERNAL",
      status: { $in: ["ACTIVE", "FLAGGED"] },
    }),
    Feedback.find({ userId: user.id })
      .select("eventId wasAccurate")
      .lean(),
    Event.aggregate([
      { $match: { userId, createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$createdAt",
              timezone: "UTC",
            },
          },
          avgRisk: { $avg: "$riskScore" },
          events: { $sum: 1 },
          blocked: {
            $sum: { $cond: [{ $eq: ["$decision", "BLOCKED"] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Event.aggregate([
      { $match: { userId } },
      { $group: { _id: "$attackType", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Event.find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("agentId", "name")
      .select("toolName decision riskScore attackType createdAt agentId")
      .lean(),
  ]);

  // Precision / recall from explicit analyst feedback.
  const feedbackEventIds = feedbackDocs.map((item) => item.eventId);
  const feedbackEvents = feedbackEventIds.length
    ? await Event.find({
        _id: { $in: feedbackEventIds },
        userId: user.id,
      })
        .select("decision")
        .lean()
    : [];
  const decisionById = new Map(
    feedbackEvents.map((item) => [String(item._id), item.decision])
  );

  let truePositives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;
  let trueNegatives = 0;

  for (const item of feedbackDocs) {
    const decision = decisionById.get(String(item.eventId));
    if (!decision) continue;
    const isAlert = decision !== "ALLOW";
    if (item.wasAccurate) {
      if (isAlert) truePositives += 1;
      else trueNegatives += 1;
    } else if (isAlert) {
      falsePositives += 1;
    } else {
      falseNegatives += 1;
    }
  }

  const feedbackTotal =
    truePositives + falsePositives + falseNegatives + trueNegatives;
  const precision =
    truePositives + falsePositives > 0
      ? truePositives / (truePositives + falsePositives)
      : null;
  const recall =
    truePositives + falseNegatives > 0
      ? truePositives / (truePositives + falseNegatives)
      : null;
  const accuracy =
    feedbackTotal > 0 ? (truePositives + trueNegatives) / feedbackTotal : null;

  const trendByDate = new Map(trendRows.map((row) => [row._id, row]));
  const riskTrend = [];
  for (let index = 0; index < TREND_DAYS; index += 1) {
    const day = new Date(since.getTime() + index * DAY_MS);
    const key = day.toISOString().slice(0, 10);
    const row = trendByDate.get(key);
    riskTrend.push({
      date: key,
      avgRisk: row ? Math.round(row.avgRisk) : 0,
      events: row?.events || 0,
      blocked: row?.blocked || 0,
    });
  }

  const attackDistribution = attackRows.map((row) => ({
    attackType: row._id,
    count: row.count,
  }));

  const recentEvents = recentDocs.map(
    ({ _id, agentId: populatedAgent, ...rest }) => ({
      id: String(_id),
      agentName: populatedAgent?.name || "Unknown agent",
      ...rest,
    })
  );

  return ok({
    totals: { inspected: total, allowed, flagged, blocked },
    activeTaintAlerts,
    agents: {
      total: agents.length,
      active: agents.filter((agent) => agent.status === "ACTIVE").length,
    },
    feedback: {
      total: feedbackTotal,
      truePositives,
      falsePositives,
      falseNegatives,
      trueNegatives,
      precision,
      recall,
      accuracy,
    },
    riskTrend,
    attackDistribution,
    recentEvents,
  });
});
