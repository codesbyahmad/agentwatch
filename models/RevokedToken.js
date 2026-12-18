import mongoose from "mongoose";

const RevokedTokenSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true, index: true },
  agentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Agent",
    required: true,
    index: true,
  },
  reason: { type: String, default: "Manual revocation" },
  expiresAt: {
    type: Date,
    required: true,
    index: { expires: 0 },
  },
});

export default mongoose.models.RevokedToken ||
  mongoose.model("RevokedToken", RevokedTokenSchema);
