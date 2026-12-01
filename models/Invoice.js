import mongoose from "mongoose";

const lineSchema = new mongoose.Schema(
  {
    id: String,
    pid: String,
    name: String,
    code: String,
    category: String,
    categoryKey: String,
    hsn: { type: String, default: "8415" },
    unit: { type: String, default: "Nos" },
    qty: { type: Number, default: 1 },
    rate: { type: Number, default: 0 },
    disc: { type: Number, default: 0 },
    gst: { type: Number, default: 18 },
    taxIncl: { type: Boolean, default: false },
    italic: { type: Boolean, default: false },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    templateType: {
      type: String,
      enum: ["glam_po", "detailed_4page_po"],
      default: "glam_po",
    },
    invoiceNumber: { type: String, default: "" },
    invoiceDate: { type: String, default: "" },
    documentTitle: { type: String, default: "PURCHASE ORDER" },
    buyer: { type: mongoose.Schema.Types.Mixed, default: {} },
    vendor: { type: mongoose.Schema.Types.Mixed, default: {} },
    consignee: { type: mongoose.Schema.Types.Mixed, default: {} },
    poMeta: { type: mongoose.Schema.Types.Mixed, default: {} },
    signatories: { type: [mongoose.Schema.Types.Mixed], default: [] },
    lines: { type: [lineSchema], default: [] },
    total: { type: Number, default: 0 },
    isDemoSeed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("Invoice", invoiceSchema);
