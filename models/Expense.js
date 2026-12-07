import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    category: {
      type: String,
      enum: ["Material", "Rent", "Staff", "Electricity", "Transport", "Other"],
      default: "Other",
    },
    amount: { type: Number, required: true, min: 0 }, // integer paise
    date: { type: Date, default: Date.now },
    note: { type: String, default: "", maxlength: 300 },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

expenseSchema.index({ shopId: 1, date: -1 });

export default mongoose.model("Expense", expenseSchema);
