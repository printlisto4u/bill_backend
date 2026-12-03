import "dotenv/config";

function parseCloudinaryUrl(rawUrl) {
  if (!rawUrl) return {};
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "cloudinary:") return {};
    return {
      cloudName: u.hostname || "",
      apiKey: decodeURIComponent(u.username || ""),
      apiSecret: decodeURIComponent(u.password || ""),
    };
  } catch {
    return {};
  }
}

const fromUrl = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
const cloudName = process.env.CLOUDINARY_CLOUD_NAME || fromUrl.cloudName || "dd4fdmtmj";
const apiKey = process.env.CLOUDINARY_API_KEY || fromUrl.apiKey || "242279949628983";
const apiSecret =
  process.env.CLOUDINARY_API_SECRET || fromUrl.apiSecret || "iS8d_REypQ4wai5kOXyqP7Fj30Y";

const hasCloudinaryCreds = Boolean(cloudName && apiKey && apiSecret);
const wantsCloudinary =
  process.env.STORAGE_PROVIDER === "cloudinary" ||
  process.env.CLOUDINARY_USE_CLOUDINARY === "true" ||
  (hasCloudinaryCreds && process.env.STORAGE_PROVIDER !== "local");

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5001),
  mongoUri: process.env.MONGODB_URI || "",
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "dev-access-secret-change-in-prod",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "dev-refresh-secret-change-in-prod",
  accessTokenTtl: process.env.JWT_ACCESS_TTL || "15m",
  refreshTokenTtl: process.env.JWT_REFRESH_TTL || "30d",
  otpDevMode: process.env.OTP_DEV_MODE !== "false",
  corsOrigin: process.env.CORS_ORIGIN || "*",
  storageProvider: wantsCloudinary ? "cloudinary" : "local",
  assetSigningSecret:
    process.env.ASSET_SIGNING_SECRET || process.env.JWT_ACCESS_SECRET || "dev-asset-secret",
  cloudinary: {
    cloudName,
    apiKey,
    apiSecret,
  },
};
