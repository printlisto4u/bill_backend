import mongoose from "mongoose";

const templateUploadSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    originalFileUrl: { type: String, default: "" },
    cleanedImageUrl: { type: String, default: "" },
    pages: {
      type: [{ pageIndex: Number, cleanedImageUrl: String, signedImageUrl: String }],
      default: [],
    },
    fileType: { type: String, default: "image/png" },
    status: {
      type: String,
      enum: ["uploaded", "processing", "ready", "fallback_overlay", "failed"],
      default: "uploaded",
    },
    recommendedMode: {
      type: String,
      enum: ["overlay", "smart_rebuild"],
      default: "smart_rebuild",
    },
    mode: {
      type: String,
      enum: ["overlay", "smart_rebuild"],
      default: "smart_rebuild",
    },
    extractedJson: { type: mongoose.Schema.Types.Mixed, default: null },
    recommendedSettings: { type: mongoose.Schema.Types.Mixed, default: null },
    overlayConfig: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: "" },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

templateUploadSchema.index({ shopId: 1, createdAt: -1 });

export default mongoose.model("TemplateUpload", templateUploadSchema);
