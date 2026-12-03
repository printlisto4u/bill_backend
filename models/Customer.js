import mongoose from "mongoose";

const customerSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    address: { type: String, default: "" },
    gstin: { type: String, default: "" },
    state: { type: String, default: "" },
    stateCode: { type: String, default: "" },
    openingBalance: { type: Number, default: 0 }, // integer paise (positive = customer owes shop)
    creditBalance: { type: Number, default: 0 }, // integer paise (advance credit held by shop)
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

customerSchema.index({ shopId: 1, name: 1 });
customerSchema.index({ shopId: 1, phone: 1 });

export default mongoose.model("Customer", customerSchema);
