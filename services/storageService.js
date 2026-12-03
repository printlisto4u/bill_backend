import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_UPLOAD_DIR = path.resolve(__dirname, "..", "uploads");

/**
 * Pluggable image storage service (Cloudinary or local /uploads fallback).
 * Never stores base64 strings in MongoDB.
 */
export async function uploadImageBuffer(buffer, { folder = "shops", originalName = "image.png", mimeType = "image/png" } = {}) {
  if (env.storageProvider === "cloudinary" && env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret) {
    return uploadToCloudinary(buffer, { folder, mimeType });
  }

  // Local disk fallback for development
  const targetDir = path.join(LOCAL_UPLOAD_DIR, folder);
  fs.mkdirSync(targetDir, { recursive: true });
  const ext = path.extname(originalName) || `.${mimeType.split("/")[1] || "png"}`;
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const fullPath = path.join(targetDir, filename);
  await fs.promises.writeFile(fullPath, buffer);
  return {
    url: `/uploads/${folder}/${filename}`,
    provider: "local",
  };
}

async function uploadToCloudinary(buffer, { folder, mimeType }) {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  const timestamp = Math.floor(Date.now() / 1000);
  const sigStr = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(sigStr).digest("hex");

  const form = new FormData();
  const blob = new Blob([buffer], { type: mimeType });
  form.append("file", blob, "upload.png");
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Cloudinary upload failed");
  }
  return { url: data.secure_url, provider: "cloudinary" };
}
