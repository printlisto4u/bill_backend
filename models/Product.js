import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    nameHindi: { type: String, default: "", trim: true },
    code: { type: String, default: "", trim: true },
    category: { type: String, default: "General", trim: true },
    hsn: { type: String, default: "", trim: true },
    unit: { type: String, default: "Nos", trim: true },
    rate: { type: Number, default: 0 }, // integer paise
    costPrice: { type: Number, default: 0 }, // purchase cost in integer paise (for profit)
    gstPercent: { type: Number, default: 0 }, // 0, 5, 12, 18, 28
    taxIncl: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

productSchema.index({ shopId: 1, name: 1 });
productSchema.index({ shopId: 1, category: 1 });

export default mongoose.model("Product", productSchema);
