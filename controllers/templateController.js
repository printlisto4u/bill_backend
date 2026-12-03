import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";
import Shop from "../models/Shop.js";
import TemplateUpload from "../models/TemplateUpload.js";
import BillTemplate from "../models/BillTemplate.js";
import { logAudit } from "../services/auditService.js";
import { uploadImageBuffer } from "../services/storageService.js";
import { signAssetUrl, verifySignedAssetQuery } from "../services/signedUrlService.js";
import {
  cropBoundingBox,
  preprocessBillImage,
  validateUploadFile,
} from "../services/imagePreprocessService.js";
import {
  DEFAULT_OVERLAY_FIELDS,
  extractBillLayoutWithRetry,
  getVisionProvider,
  mapVisionToBillSettings,
} from "../services/visionService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRIVATE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "bill_private_uploads")
  : path.resolve(__dirname, "..", "private_uploads");

const PLAN_LIMITS = {
  free: { uploadsPerMonth: 5, templates: 3 },
  basic: { uploadsPerMonth: 25, templates: 10 },
  pro: { uploadsPerMonth: Infinity, templates: Infinity },
};

async function savePrivateBuffer(buffer, shopId, prefix = "bill") {
  const relDir = path.join("templates", String(shopId));
  const fullDir = path.join(PRIVATE_DIR, relDir);
  fs.mkdirSync(fullDir, { recursive: true });
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.png`;
  const relPath = path.join(relDir, filename).replace(/\\/g, "/");
  await fs.promises.writeFile(path.join(PRIVATE_DIR, relPath), buffer);
  return relPath;
}

export async function uploadBillForTemplate(req, res, next) {
  try {
    const uploadedFiles = req.files?.files?.length
      ? req.files.files
      : req.files?.file?.length
      ? req.files.file
      : req.file
      ? [req.file]
      : [];

    if (!uploadedFiles.length) {
      return res.status(400).json({
        error: "Please select a photo or PDF / कृपया बिल की फोटो या PDF चुनें",
      });
    }

    for (const f of uploadedFiles) {
      const check = validateUploadFile(f);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
    }

    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    const limits = PLAN_LIMITS[shop?.plan || "free"] || PLAN_LIMITS.free;

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthUploads = await TemplateUpload.countDocuments({
      shopId: req.auth.shopId,
      createdAt: { $gte: monthStart },
      deletedAt: null,
    });
    if (monthUploads >= limits.uploadsPerMonth) {
      return res.status(403).json({
        error: `Monthly upload limit (${limits.uploadsPerMonth}) reached for your ${shop?.plan || "free"} plan.`,
      });
    }

    const pages = [];
    for (let i = 0; i < uploadedFiles.length; i++) {
      const f = uploadedFiles[i];
      const { buffer: cleanedBuf } = await preprocessBillImage(f.buffer, f.mimetype);
      const cleanedPath = await savePrivateBuffer(cleanedBuf, req.auth.shopId, `cleaned-p${i + 1}`);

      let publicOrSignedUrl = signAssetUrl(cleanedPath, req.auth.shopId);
      if (env.storageProvider === "cloudinary") {
        const up = await uploadImageBuffer(cleanedBuf, {
          folder: `templates/${req.auth.shopId}`,
          originalName: `bill-page${i + 1}.png`,
          mimeType: "image/png",
        });
        publicOrSignedUrl = up.url;
      }

      pages.push({
        pageIndex: i,
        cleanedImageUrl: cleanedPath,
        signedImageUrl: publicOrSignedUrl,
      });
    }

    const uploadDoc = await TemplateUpload.create({
      shopId: req.auth.shopId,
      originalFileUrl: pages[0].cleanedImageUrl,
      cleanedImageUrl: pages[0].cleanedImageUrl,
      pages,
      fileType: uploadedFiles[0].mimetype,
      status: "uploaded",
      recommendedMode: "overlay",
      deletedAt: null,
    });

    res.status(201).json({
      uploadId: uploadDoc._id,
      status: uploadDoc.status,
      recommendedMode: uploadDoc.recommendedMode,
      signedImageUrl: pages[0].signedImageUrl,
      pages,
    });
  } catch (err) {
    next(err);
  }
}

async function runAnalysisJob(uploadDoc, requestedMode) {
  try {
    const fullPath = path.join(PRIVATE_DIR, uploadDoc.cleanedImageUrl);
    const imageBuffer = await fs.promises.readFile(fullPath);

    const overlayPages = (uploadDoc.pages?.length
      ? uploadDoc.pages
      : [{ pageIndex: 0, cleanedImageUrl: uploadDoc.cleanedImageUrl, signedImageUrl: "" }]
    ).map((p) => ({
      pageIndex: p.pageIndex ?? 0,
      backgroundUrl:
        p.signedImageUrl ||
        signAssetUrl(p.cleanedImageUrl || uploadDoc.cleanedImageUrl, uploadDoc.shopId, 86400 * 30),
    }));

    if (requestedMode === "overlay") {
      uploadDoc.mode = "overlay";
      uploadDoc.status = "ready";
      uploadDoc.overlayConfig = {
        backgroundUrl: overlayPages[0]?.backgroundUrl || "",
        pages: overlayPages,
        paperSize: "A4",
        printDataOnly: false,
        fields: DEFAULT_OVERLAY_FIELDS,
      };
      await uploadDoc.save();
      return;
    }

    // Mode B: Smart rebuild with retry + fallback to Mode A
    const provider = getVisionProvider();
    const res = await extractBillLayoutWithRetry(provider, imageBuffer);

    if (!res.ok) {
      uploadDoc.mode = "overlay";
      uploadDoc.recommendedMode = "overlay";
      uploadDoc.status = "fallback_overlay";
      uploadDoc.error = res.error;
      uploadDoc.overlayConfig = {
        backgroundUrl: signAssetUrl(uploadDoc.cleanedImageUrl, uploadDoc.shopId, 86400 * 30),
        paperSize: "A4",
        printDataOnly: false,
        fields: DEFAULT_OVERLAY_FIELDS,
      };
      await uploadDoc.save();
      return;
    }

    const extracted = res.data;
    let logoUrl = "";
    let stampUrl = "";

    if (extracted.logoBox) {
      const logoBuf = await cropBoundingBox(imageBuffer, extracted.logoBox);
      if (logoBuf) {
        const up = await uploadImageBuffer(logoBuf, {
          folder: `shops/${uploadDoc.shopId}`,
          originalName: "logo.png",
        });
        logoUrl = up.url;
      }
    }
    if (extracted.stampBox) {
      const stampBuf = await cropBoundingBox(imageBuffer, extracted.stampBox);
      if (stampBuf) {
        const up = await uploadImageBuffer(stampBuf, {
          folder: `shops/${uploadDoc.shopId}`,
          originalName: "stamp.png",
        });
        stampUrl = up.url;
      }
    }

    const recommendedMode = extracted.isPrePrintedStationery ? "overlay" : extracted.recommendedMode;
    uploadDoc.mode = "smart_rebuild";
    uploadDoc.recommendedMode = recommendedMode;
    uploadDoc.extractedJson = extracted;
    uploadDoc.recommendedSettings = mapVisionToBillSettings(extracted, { logoUrl, stampUrl });
    uploadDoc.overlayConfig = {
      backgroundUrl: overlayPages[0]?.backgroundUrl || "",
      pages: overlayPages,
      paperSize: "A4",
      printDataOnly: extracted.isPrePrintedStationery,
      fields: DEFAULT_OVERLAY_FIELDS,
    };
    uploadDoc.status = "ready";
    await uploadDoc.save();
  } catch (err) {
    uploadDoc.status = "failed";
    uploadDoc.error = err.message || "Analysis failed";
    await uploadDoc.save();
  }
}

export async function analyzeUpload(req, res, next) {
  try {
    const uploadDoc = await TemplateUpload.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!uploadDoc) return res.status(404).json({ error: "Upload not found" });

    const mode = req.body?.mode === "overlay" ? "overlay" : "smart_rebuild";
    uploadDoc.status = "processing";
    uploadDoc.mode = mode;
    uploadDoc.error = "";
    await uploadDoc.save();

    // Run async in background so serverless/slow networks can poll /status
    setImmediate(() => {
      runAnalysisJob(uploadDoc, mode);
    });

    res.json({
      uploadId: uploadDoc._id,
      status: uploadDoc.status,
      mode: uploadDoc.mode,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUploadStatus(req, res, next) {
  try {
    const uploadDoc = await TemplateUpload.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!uploadDoc) return res.status(404).json({ error: "Upload not found" });

    res.json({
      uploadId: uploadDoc._id,
      status: uploadDoc.status,
      mode: uploadDoc.mode,
      recommendedMode: uploadDoc.recommendedMode,
      extractedJson: uploadDoc.extractedJson,
      recommendedSettings: uploadDoc.recommendedSettings,
      overlayConfig: uploadDoc.overlayConfig,
      pages: uploadDoc.pages || [],
      signedImageUrl:
        uploadDoc.pages?.[0]?.signedImageUrl ||
        (uploadDoc.cleanedImageUrl
          ? signAssetUrl(uploadDoc.cleanedImageUrl, req.auth.shopId)
          : ""),
      error: uploadDoc.error,
    });
  } catch (err) {
    next(err);
  }
}

export async function listTemplates(req, res, next) {
  try {
    const templates = await BillTemplate.find(req.shopFilter).sort({ isDefault: -1, updatedAt: -1 });
    res.json(templates);
  } catch (err) {
    next(err);
  }
}

export async function createTemplate(req, res, next) {
  try {
    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    const limits = PLAN_LIMITS[shop?.plan || "free"] || PLAN_LIMITS.free;
    const count = await BillTemplate.countDocuments(req.shopFilter);
    if (count >= limits.templates) {
      return res.status(403).json({
        error: `Template limit (${limits.templates}) reached for your ${shop?.plan || "free"} plan.`,
      });
    }

    const { uploadId, name, mode, settings, overlayConfig, previewImageUrl, isDefault } = req.body;
    if (isDefault) {
      await BillTemplate.updateMany(req.shopFilter, { $set: { isDefault: false } });
    }

    const template = await BillTemplate.create({
      shopId: req.auth.shopId,
      uploadId: uploadId || null,
      name: name?.trim() || "My Bill Template",
      mode,
      settings: settings || null,
      overlayConfig: overlayConfig || undefined,
      previewImageUrl: previewImageUrl || "",
      isDefault: Boolean(isDefault),
      version: 1,
      history: [],
      deletedAt: null,
    });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "create",
      entityType: "template",
      entityId: template._id,
      details: { name: template.name, mode: template.mode },
    });

    res.status(201).json(template);
  } catch (err) {
    next(err);
  }
}

export async function updateTemplate(req, res, next) {
  try {
    const tpl = await BillTemplate.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!tpl) return res.status(404).json({ error: "Template not found" });

    // Save version history snapshot before mutating settings/overlayConfig
    if (req.body.settings || req.body.overlayConfig) {
      tpl.history.push({
        version: tpl.version,
        mode: tpl.mode,
        settings: tpl.settings,
        overlayConfig: tpl.overlayConfig,
        savedAt: new Date(),
      });
      tpl.version += 1;
    }

    if (req.body.name !== undefined) tpl.name = req.body.name.trim();
    if (req.body.mode !== undefined) tpl.mode = req.body.mode;
    if (req.body.settings !== undefined) tpl.settings = req.body.settings;
    if (req.body.overlayConfig !== undefined) tpl.overlayConfig = req.body.overlayConfig;
    await tpl.save();

    res.json(tpl);
  } catch (err) {
    next(err);
  }
}

export async function setDefaultTemplate(req, res, next) {
  try {
    const tpl = await BillTemplate.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!tpl) return res.status(404).json({ error: "Template not found" });

    await BillTemplate.updateMany(req.shopFilter, { $set: { isDefault: false } });
    tpl.isDefault = true;
    await tpl.save();

    if (tpl.mode === "smart_rebuild" && tpl.settings) {
      await Shop.updateOne(
        { _id: req.auth.shopId, deletedAt: null },
        { $set: { billSettings: tpl.settings } }
      );
    }

    res.json(tpl);
  } catch (err) {
    next(err);
  }
}

export async function duplicateTemplate(req, res, next) {
  try {
    const orig = await BillTemplate.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!orig) return res.status(404).json({ error: "Template not found" });

    const copy = await BillTemplate.create({
      shopId: req.auth.shopId,
      uploadId: orig.uploadId,
      name: `${orig.name} (Copy)`,
      mode: orig.mode,
      settings: orig.settings,
      overlayConfig: orig.overlayConfig,
      previewImageUrl: orig.previewImageUrl,
      isDefault: false,
      version: 1,
      history: [],
      deletedAt: null,
    });
    res.status(201).json(copy);
  } catch (err) {
    next(err);
  }
}

export async function deleteTemplate(req, res, next) {
  try {
    const tpl = await BillTemplate.findOneAndUpdate(
      { _id: req.params.id, ...req.shopFilter },
      { $set: { deletedAt: new Date(), isDefault: false } },
      { new: true }
    );
    if (!tpl) return res.status(404).json({ error: "Template not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteOriginalUpload(req, res, next) {
  try {
    const up = await TemplateUpload.findOne({ _id: req.params.uploadId, ...req.shopFilter });
    if (!up) return res.status(404).json({ error: "Upload not found" });

    if (up.cleanedImageUrl) {
      const fullPath = path.join(PRIVATE_DIR, up.cleanedImageUrl);
      await fs.promises.unlink(fullPath).catch(() => {});
    }
    up.originalFileUrl = "";
    up.cleanedImageUrl = "";
    up.deletedAt = new Date();
    await up.save();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function serveSignedAsset(req, res, next) {
  try {
    const { path: assetPath, shopId, exp, sig } = req.query;
    if (!verifySignedAssetQuery({ path: assetPath, shopId, exp, sig })) {
      return res.status(403).json({ error: "Invalid or expired signed asset URL" });
    }
    const safeRel = path.normalize(String(assetPath)).replace(/^(\.\.(\/|\\|$))+/, "");
    if (!safeRel.startsWith(`templates${path.sep}${shopId}`) && !safeRel.startsWith(`templates/${shopId}`)) {
      return res.status(403).json({ error: "Tenant path mismatch" });
    }
    const fullPath = path.join(PRIVATE_DIR, safeRel);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: "Asset not found" });
    }
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
}
