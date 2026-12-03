import Shop from "../models/Shop.js";
import { logAudit } from "../services/auditService.js";
import { uploadImageBuffer } from "../services/storageService.js";

export async function getShop(req, res, next) {
  try {
    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    if (!shop) return res.status(404).json({ error: "Shop not found" });
    res.json(shop);
  } catch (err) {
    next(err);
  }
}

export async function updateShop(req, res, next) {
  try {
    const update = { ...req.body };
    delete update._id;
    delete update.plan;
    delete update.deletedAt;

    const shop = await Shop.findOneAndUpdate(
      { _id: req.auth.shopId, deletedAt: null },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "shop",
      entityId: shop._id,
      details: { fields: Object.keys(update) },
    });

    res.json(shop);
  } catch (err) {
    next(err);
  }
}

export async function updateBillSettings(req, res, next) {
  try {
    const { billSettings, onboardingCompleted } = req.body;
    const setObj = { billSettings };
    if (typeof onboardingCompleted === "boolean") {
      setObj.onboardingCompleted = onboardingCompleted;
    }

    const shop = await Shop.findOneAndUpdate(
      { _id: req.auth.shopId, deletedAt: null },
      { $set: setObj },
      { new: true, runValidators: true }
    );
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "shop",
      entityId: shop._id,
      details: { billSettingsPreset: billSettings?.preset },
    });

    res.json(shop);
  } catch (err) {
    next(err);
  }
}

export async function uploadShopAsset(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image file uploaded" });
    }
    const { url, provider } = await uploadImageBuffer(req.file.buffer, {
      folder: `shops/${req.auth.shopId}`,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
    });
    res.json({ url, provider });
  } catch (err) {
    next(err);
  }
}
