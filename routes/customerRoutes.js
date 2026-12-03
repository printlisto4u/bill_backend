import express from "express";
import {
  bulkDeleteCustomers,
  createCustomer,
  deleteCustomer,
  listCustomers,
  updateCustomer,
} from "../controllers/customerController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";
import { validate } from "../middleware/validate.js";
import { customerSchema } from "../validators/schemas.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", listCustomers);
router.post("/bulk-delete", requireRole("owner"), bulkDeleteCustomers);
router.post("/", validate(customerSchema), createCustomer);
router.put("/:id", validate(customerSchema.partial()), updateCustomer);
router.delete("/:id", requireRole("owner"), deleteCustomer);

export default router;
