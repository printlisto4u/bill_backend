import mongoose from "mongoose";

const billSettingsSchema = new mongoose.Schema(
  {
    preset: {
      type: String,
      enum: ["simple_shop", "glam_po", "detailed_4page_po", "star_printing"],
      default: "simple_shop",
    },
    secondaryPhone: { type: String, default: "" },
    invoicePrefix: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    stampUrl: { type: String, default: "" },
    signatureUrl: { type: String, default: "" },
    accentColor: { type: String, default: "#0f766e" },
    secondaryColor: { type: String, default: "#e0f2fe" },
    fontSize: { type: String, enum: ["sm", "md", "lg"], default: "md" },
    paperSize: { type: String, enum: ["A4", "A5"], default: "A4" },
    printLanguage: { type: String, enum: ["en", "hi", "both"], default: "both" },
    columns: {
      hsn: { type: Boolean, default: true },
      discount: { type: Boolean, default: false },
      gst: { type: Boolean, default: true },
      unit: { type: Boolean, default: true },
    },
    columnLabels: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    fieldLabels: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    customFields: {
      type: [{ key: String, value: String }],
      default: [],
    },
    headerText: { type: String, default: "" },
    footerText: { type: String, default: "Thank you for your business! / आपके व्यापार के लिए धन्यवाद!" },
    terms: {
      type: [String],
      default: [
        "1. Goods once sold will not be taken back.",
        "2. Subject to local jurisdiction.",
      ],
    },
    bank: {
      beneficiary: { type: String, default: "" },
      bankName: { type: String, default: "" },
      accountNumber: { type: String, default: "" },
      ifsc: { type: String, default: "" },
      branch: { type: String, default: "" },
    },
    upiId: { type: String, default: "" },
    upiName: { type: String, default: "" },
    qrImageUrl: { type: String, default: "" },
    showUpiQr: { type: Boolean, default: true },
    showBankDetails: { type: Boolean, default: true },
    showSignature: { type: Boolean, default: true },
    showStamp: { type: Boolean, default: false },
    signatories: {
      type: [
        {
          role: { type: String, default: "Authorised Signatory" },
          dept: { type: String, default: "" },
          name: { type: String, default: "" },
          signatureUrl: { type: String, default: "" },
        },
      ],
      default: [],
    },
    extraPages: {
      type: [
        {
          title: { type: String, default: "" },
          content: { type: String, default: "" },
        },
      ],
      default: [],
    },
  },
  { _id: false }
);

const shopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: "" },
    category: { type: String, default: "general" }, // kirana, printing, stationery, repair, hardware, etc.
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    address: { type: String, default: "" },
    state: { type: String, default: "Maharashtra" },
    stateCode: { type: String, default: "27" },
    gstEnabled: { type: Boolean, default: false },
    gstin: { type: String, default: "" },
    pan: { type: String, default: "" },
    plan: { type: String, enum: ["free", "basic", "pro"], default: "free" },
    onboardingCompleted: { type: Boolean, default: false },
    billSettings: { type: billSettingsSchema, default: () => ({}) },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

export default mongoose.model("Shop", shopSchema);
