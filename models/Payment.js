import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
    },
    amount: { type: Number, required: true }, // integer paise
    mode: {
      type: String,
      enum: ["cash", "upi", "bank", "cheque"],
      default: "cash",
    },
    isAdvance: { type: Boolean, default: false },
    dateTime: { type: Date, default: Date.now },
    note: { type: String, default: "" },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

paymentSchema.index({ shopId: 1, customerId: 1 });
paymentSchema.index({ shopId: 1, invoiceId: 1 });
paymentSchema.index({ shopId: 1, dateTime: -1 });

export default mongoose.model("Payment", paymentSchema);
