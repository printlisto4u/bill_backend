import express from "express";
import {
  logout,
  me,
  refresh,
  requestOtp,
  updateLanguage,
  verifyOtp,
} from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  languageSchema,
  refreshSchema,
  requestOtpSchema,
  verifyOtpSchema,
} from "../validators/schemas.js";

const router = express.Router();

router.post("/request-otp", validate(requestOtpSchema), requestOtp);
router.post("/verify-otp", validate(verifyOtpSchema), verifyOtp);
router.post("/refresh", validate(refreshSchema), refresh);
router.post("/logout", requireAuth, logout);
router.get("/me", requireAuth, me);
router.patch("/language", requireAuth, validate(languageSchema), updateLanguage);

export default router;
