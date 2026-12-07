import express from "express";
import {
  createExpense,
  deleteExpense,
  getDashboardSummary,
} from "../controllers/dashboardController.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);

router.get("/summary", getDashboardSummary);
router.post("/expenses", createExpense);
router.delete("/expenses/:id", deleteExpense);

export default router;
