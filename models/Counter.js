import mongoose from "mongoose";

const counterSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
    },
    series: { type: String, required: true, trim: true },
    lastNumber: { type: Number, default: 0 },
  },
  { timestamps: true }
);

counterSchema.index({ shopId: 1, series: 1 }, { unique: true });

export default mongoose.model("Counter", counterSchema);
