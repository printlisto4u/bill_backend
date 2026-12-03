import AuditLog from "../models/AuditLog.js";

export async function logAudit({ shopId, userId = null, action, entityType, entityId = null, details = {} }) {
  try {
    await AuditLog.create({
      shopId,
      userId,
      action,
      entityType,
      entityId,
      details,
    });
  } catch (err) {
    console.error("AuditLog write failed:", err.message);
  }
}
