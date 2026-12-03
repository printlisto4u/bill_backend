import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    action: { type: String, required: true }, // create, update, finalize, cancel, delete, payment
    entityType: { type: String, required: true }, // invoice, payment, shop, product, customer
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

auditLogSchema.index({ shopId: 1, createdAt: -1 });

export default mongoose.model("AuditLog", auditLogSchema);
