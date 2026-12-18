import mongoose from "mongoose";

const TrajectorySchema = new mongoose.Schema(
  {
    agentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Agent",
      required: true,
      index: true,
    },
    sessionId: { type: String, required: true, trim: true },
    taintLevel: {
      type: String,
      enum: ["TRUSTED_USER", "INTERNAL_TOOL", "UNTRUSTED_EXTERNAL"],
      default: "TRUSTED_USER",
    },
    lastSequence: { type: Number, default: 0 },
    lastEventHash: { type: String, default: "0".repeat(64) },
    riskPeak: { type: Number, default: 0, min: 0, max: 100 },
    status: {
      type: String,
      enum: ["ACTIVE", "FLAGGED", "BLOCKED"],
      default: "ACTIVE",
    },
  },
  { timestamps: true }
);

TrajectorySchema.index({ agentId: 1, sessionId: 1 }, { unique: true });

export default mongoose.models.Trajectory ||
  mongoose.model("Trajectory", TrajectorySchema);
