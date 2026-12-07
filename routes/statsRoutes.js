import express from "express";
import { getDashboardStats } from "../controllers/statsController.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);
router.get("/", getDashboardStats);

export default router;
