import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    phone: { type: String, required: true, unique: true, trim: true },
    name: { type: String, default: "Shop Owner", trim: true },
    role: { type: String, enum: ["owner", "staff"], default: "owner" },
    language: { type: String, enum: ["en", "hi"], default: "en" },
    otpHash: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    refreshTokenHash: { type: String, default: null },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

userSchema.index({ shopId: 1, role: 1 });

export default mongoose.model("User", userSchema);
