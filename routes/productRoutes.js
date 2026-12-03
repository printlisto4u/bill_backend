import express from "express";
import multer from "multer";
import {
  createProduct,
  deleteProduct,
  downloadSampleCsv,
  importProducts,
  listProducts,
  updateProduct,
} from "../controllers/productController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";
import { validate } from "../middleware/validate.js";
import { productSchema } from "../validators/schemas.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get("/sample-csv", downloadSampleCsv);

router.use(requireAuth);

router.get("/", listProducts);
router.post("/", validate(productSchema), createProduct);
router.post("/import", upload.single("file"), importProducts);
router.put("/:id", validate(productSchema.partial()), updateProduct);
router.delete("/:id", requireRole("owner"), deleteProduct);

export default router;
