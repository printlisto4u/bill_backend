import Shop from "../models/Shop.js";
import User from "../models/User.js";
import { env } from "../config/env.js";
import {
  generateOtp,
  hashSecret,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../services/authService.js";
import { getSmsProvider } from "../services/smsService.js";

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export async function requestOtp(req, res, next) {
  try {
    const phone = normalizePhone(req.body.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number" });
    }

    let user = await User.findOne({ phone, deletedAt: null });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const shop = await Shop.create({
        name: req.body.shopName?.trim() || "My Shop",
        phone,
        onboardingCompleted: false,
      });
      user = await User.create({
        shopId: shop._id,
        phone,
        name: "Shop Owner",
        role: "owner",
        language: req.body.language === "hi" ? "hi" : "en",
      });
    }

    const otp = generateOtp();
    user.otpHash = hashSecret(otp);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    await getSmsProvider().sendOtp(phone, otp);

    const payload = {
      ok: true,
      message: "OTP sent successfully",
      isNewUser,
    };
    if (env.otpDevMode) {
      payload.devOtp = otp;
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
}

export async function verifyOtp(req, res, next) {
  try {
    const phone = normalizePhone(req.body.phone);
    const otp = String(req.body.otp || "").trim();

    const user = await User.findOne({ phone, deletedAt: null });
    if (!user || !user.otpHash || !user.otpExpiresAt) {
      return res.status(400).json({ error: "OTP not requested or expired" });
    }
    if (user.otpExpiresAt < new Date()) {
      return res.status(400).json({ error: "OTP has expired. Please request a new one." });
    }
    if (hashSecret(otp) !== user.otpHash) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    const shop = await Shop.findOne({ _id: user.shopId, deletedAt: null });
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    user.otpHash = null;
    user.otpExpiresAt = null;
    user.refreshTokenHash = hashSecret(refreshToken);
    await user.save();

    res.json({
      accessToken,
      refreshToken,
      user: {
        _id: user._id,
        phone: user.phone,
        name: user.name,
        role: user.role,
        language: user.language,
        shopId: user.shopId,
      },
      shop,
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: "Refresh token required" });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const user = await User.findOne({ _id: decoded.sub, deletedAt: null });
    if (!user || user.refreshTokenHash !== hashSecret(refreshToken)) {
      return res.status(401).json({ error: "Refresh token revoked" });
    }

    const nextAccess = signAccessToken(user);
    const nextRefresh = signRefreshToken(user);
    user.refreshTokenHash = hashSecret(nextRefresh);
    await user.save();

    res.json({
      accessToken: nextAccess,
      refreshToken: nextRefresh,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await User.updateOne({ _id: req.auth.userId }, { $set: { refreshTokenHash: null } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const [user, shop] = await Promise.all([
      User.findOne({ _id: req.auth.userId, deletedAt: null }).select(
        "_id phone name role language shopId"
      ),
      Shop.findOne({ _id: req.auth.shopId, deletedAt: null }),
    ]);
    if (!user || !shop) {
      return res.status(404).json({ error: "Account not found" });
    }
    res.json({ user, shop });
  } catch (err) {
    next(err);
  }
}

export async function updateLanguage(req, res, next) {
  try {
    const { language } = req.body;
    const user = await User.findOneAndUpdate(
      { _id: req.auth.userId, deletedAt: null },
      { $set: { language } },
      { new: true }
    ).select("_id phone name role language shopId");
    res.json({ user });
  } catch (err) {
    next(err);
  }
}
