import mongoose from "mongoose";

const signatorySchema = new mongoose.Schema(
  {
    id: String,
    role: String,
    dept: String,
    name: String,
    date: String,
    sigImg: String,
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    subtitle: { type: String, default: "" }, // e.g. GENERAL AIRSTAGE GALLERY
    secondaryBrand: { type: String, default: "" }, // e.g. GENERAL
    secondaryTagline: { type: String, default: "" }, // e.g. BUILDING BETTER TOGETHER
    tagline: { type: String, default: "" }, // e.g. ONE STOP SOLUTION FOR ALL BUILDING MATERIAL & HOME APPLIANCES
    addr: { type: String, default: "" },
    shopAddr: { type: String, default: "" },
    gstin: { type: String, default: "" },
    pan: { type: String, default: "" },
    state: { type: String, default: "Bihar" },
    stateCode: { type: String, default: "10" },
    phone: { type: String, default: "" },
    altPhones: { type: String, default: "" },
    email: { type: String, default: "" },
    website: { type: String, default: "" },
    logo: { type: String, default: "" },
    stampImg: { type: String, default: "" },
    theme: { type: String, default: "#c62828" },
    accent: { type: String, default: "#a9d6e5" },
    templateType: {
      type: String,
      enum: ["glam_po", "detailed_4page_po"],
      default: "glam_po",
    },
    templateConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    bank: {
      beneficiary: { type: String, default: "" },
      bankName: { type: String, default: "" },
      accountNumber: { type: String, default: "" },
      ifsc: { type: String, default: "" },
    },
    defaultVendor: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    defaultConsignee: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    defaultPoMeta: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    signatories: {
      type: [signatorySchema],
      default: [],
    },
    isDefault: { type: Boolean, default: false },
    seedKey: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("Company", companySchema);
