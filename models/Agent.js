import mongoose from "mongoose";

const AgentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    allowedTools: { type: [String], default: [] },
    hmacSecretHash: { type: String, required: true },
    status: {
      type: String,
      enum: ["ACTIVE", "PAUSED", "REVOKED"],
      default: "ACTIVE",
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.models.Agent || mongoose.model("Agent", AgentSchema);
