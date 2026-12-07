import express from "express";
import {
  bulkDeleteInvoices,
  cancelInvoice,
  createInvoice,
  deleteInvoice,
  finalizeInvoice,
  getInvoice,
  listInvoices,
  recordInvoicePayment,
  updateInvoice,
} from "../controllers/invoiceController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";
import { validate } from "../middleware/validate.js";
import { invoiceSchema } from "../validators/schemas.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", listInvoices);
router.post("/bulk-delete", requireRole("owner"), bulkDeleteInvoices);
router.get("/:id", getInvoice);
router.post("/", validate(invoiceSchema), createInvoice);
router.put("/:id", validate(invoiceSchema.partial()), updateInvoice);
router.post("/:id/finalize", finalizeInvoice);
router.post("/:id/payment", recordInvoicePayment);
router.post("/:id/cancel", cancelInvoice);
router.delete("/:id", requireRole("owner"), deleteInvoice);

export default router;
