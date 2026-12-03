import mongoose from "mongoose";

const overlayFieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, default: "" },
    pageIndex: { type: Number, default: 0 },
    xPct: { type: Number, required: true },
    yPct: { type: Number, required: true },
    wPct: { type: Number, required: true },
    hPct: { type: Number, required: true },
    fontSize: { type: Number, default: 12 },
    align: { type: String, enum: ["left", "center", "right"], default: "left" },
    maskBg: { type: Boolean, default: true },
  },
  { _id: false }
);

const billTemplateSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    uploadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TemplateUpload",
      default: null,
    },
    name: { type: String, required: true, trim: true },
    mode: {
      type: String,
      enum: ["overlay", "smart_rebuild"],
      required: true,
    },
    settings: { type: mongoose.Schema.Types.Mixed, default: null },
    overlayConfig: {
      backgroundUrl: { type: String, default: "" },
      pages: {
        type: [{ pageIndex: Number, backgroundUrl: String }],
        default: [],
      },
      paperSize: { type: String, enum: ["A4", "A5"], default: "A4" },
      printDataOnly: { type: Boolean, default: false },
      fields: { type: [overlayFieldSchema], default: [] },
    },
    previewImageUrl: { type: String, default: "" },
    isDefault: { type: Boolean, default: false },
    version: { type: Number, default: 1 },
    history: { type: [mongoose.Schema.Types.Mixed], default: [] },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

billTemplateSchema.index({ shopId: 1, isDefault: 1 });
billTemplateSchema.index({ shopId: 1, createdAt: -1 });

export default mongoose.model("BillTemplate", billTemplateSchema);
