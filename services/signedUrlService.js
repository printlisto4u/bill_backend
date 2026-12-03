import crypto from "crypto";
import { env } from "../config/env.js";

/**
 * Creates an HMAC-SHA256 signed URL path for private shop-scoped template assets.
 */
export function signAssetUrl(assetPath, shopId, ttlSeconds = 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${assetPath}:${shopId}:${exp}`;
  const sig = crypto
    .createHmac("sha256", env.assetSigningSecret)
    .update(payload)
    .digest("hex");
  const qs = new URLSearchParams({
    path: assetPath,
    shopId: String(shopId),
    exp: String(exp),
    sig,
  });
  return `/api/templates/asset?${qs.toString()}`;
}

export function verifySignedAssetQuery({ path: assetPath, shopId, exp, sig }) {
  if (!assetPath || !shopId || !exp || !sig) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const payload = `${assetPath}:${shopId}:${exp}`;
  const expected = crypto
    .createHmac("sha256", env.assetSigningSecret)
    .update(payload)
    .digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
