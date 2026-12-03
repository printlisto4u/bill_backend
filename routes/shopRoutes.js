import express from "express";
import multer from "multer";
import {
  getShop,
  seedGlamSuggaPreset,
  updateBillSettings,
  updateShop,
  uploadShopAsset,
} from "../controllers/shopController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";
import { validate } from "../middleware/validate.js";
import { updateBillSettingsBodySchema, updateShopSchema } from "../validators/schemas.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
});

router.use(requireAuth);

router.get("/", getShop);
router.put("/", requireRole("owner"), validate(updateShopSchema), updateShop);
router.put(
  "/bill-settings",
  requireRole("owner"),
  validate(updateBillSettingsBodySchema),
  updateBillSettings
);
router.post("/upload", requireRole("owner"), upload.single("file"), uploadShopAsset);
router.post("/seed-glam-sugga", requireRole("owner"), seedGlamSuggaPreset);

export default router;
