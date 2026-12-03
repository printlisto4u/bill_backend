import express from "express";
import multer from "multer";
import {
  analyzeUpload,
  createTemplate,
  deleteOriginalUpload,
  deleteTemplate,
  duplicateTemplate,
  getUploadStatus,
  listTemplates,
  serveSignedAsset,
  setDefaultTemplate,
  uploadBillForTemplate,
  updateTemplate,
} from "../controllers/templateController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 11 * 1024 * 1024 }, // controller returns friendly 10MB error
});

// Signed private asset endpoint (verified via HMAC signature + shopId + expiry)
router.get("/asset", serveSignedAsset);

router.use(requireAuth);

router.post(
  "/upload",
  requireRole("owner"),
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "files", maxCount: 10 },
  ]),
  uploadBillForTemplate
);
router.post("/:id/analyze", requireRole("owner"), analyzeUpload);
router.get("/:id/status", getUploadStatus);

router.get("/", listTemplates);
router.post("/", requireRole("owner"), createTemplate);
router.patch("/:id", requireRole("owner"), updateTemplate);
router.post("/:id/set-default", requireRole("owner"), setDefaultTemplate);
router.post("/:id/duplicate", requireRole("owner"), duplicateTemplate);
router.delete("/:id", requireRole("owner"), deleteTemplate);
router.delete("/uploads/:uploadId", requireRole("owner"), deleteOriginalUpload);

export default router;
