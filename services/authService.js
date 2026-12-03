import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function hashSecret(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

export function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      shopId: String(user.shopId),
      role: user.role,
    },
    env.jwtAccessSecret,
    { expiresIn: env.accessTokenTtl }
  );
}

export function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      shopId: String(user.shopId),
      type: "refresh",
    },
    env.jwtRefreshSecret,
    { expiresIn: env.refreshTokenTtl }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret);
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwtRefreshSecret);
}
