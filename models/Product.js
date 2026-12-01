import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, default: "" },
    category: { type: String, default: "A. OUT DOOR UNITS" },
    categoryKey: { type: String, default: "" }, // e.g. "A.", "B.", "C."
    hsn: { type: String, default: "8415" },
    unit: { type: String, default: "Nos" },
    rate: { type: Number, default: 0 },
    gst: { type: Number, default: 18 },
    taxIncl: { type: Boolean, default: false },
    demoQty: { type: Number, default: 1 },
    italic: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Product", productSchema);
