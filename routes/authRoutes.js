import express from "express";
import {
  login,
  logout,
  me,
  refresh,
  updateLanguage,
} from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  languageSchema,
  loginSchema,
  refreshSchema,
} from "../validators/schemas.js";

const router = express.Router();

router.post("/login", validate(loginSchema), login);
router.post("/refresh", validate(refreshSchema), refresh);
router.post("/logout", requireAuth, logout);
router.get("/me", requireAuth, me);
router.patch("/language", requireAuth, validate(languageSchema), updateLanguage);

export default router;
