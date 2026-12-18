import mongoose from "mongoose";

const EventSchema = new mongoose.Schema(
  {
    trajectoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Trajectory",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    agentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Agent",
      required: true,
      index: true,
    },
    sequenceNumber: { type: Number, required: true },
    timestamp: { type: Number, required: true },
    toolName: { type: String, required: true, trim: true },
    provenance: {
      type: String,
      enum: ["TRUSTED_USER", "INTERNAL_TOOL", "UNTRUSTED_EXTERNAL"],
      required: true,
    },
    redactedPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
    riskScore: { type: Number, required: true, min: 0, max: 100 },
    attackType: { type: String, required: true },
    plainEnglishReason: { type: String, required: true },
    decision: {
      type: String,
      enum: ["ALLOW", "FLAG", "BLOCKED"],
      required: true,
    },
    prevEventHash: { type: String, required: true },
    currentEventHash: { type: String, required: true },
    modelUsed: { type: String, default: "deterministic" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

EventSchema.index({ trajectoryId: 1, sequenceNumber: 1 }, { unique: true });

export default mongoose.models.Event || mongoose.model("Event", EventSchema);
