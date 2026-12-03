import sharp from "sharp";

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateUploadFile(file) {
  if (!file) {
    return {
      ok: false,
      error: "Please select a photo or PDF / कृपया बिल की फोटो या PDF चुनें",
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: "File is larger than 10 MB / फ़ाइल 10 MB से बड़ी है। कृपया छोटी फ़ाइल अपलोड करें।",
    };
  }
  if (!ALLOWED_MIMES.has(file.mimetype)) {
    return {
      ok: false,
      error:
        "Unsupported file type. Upload JPG, PNG, WebP or PDF / केवल JPG, PNG, WebP या PDF अपलोड करें।",
    };
  }
  return { ok: true };
}

/**
 * Preprocesses an uploaded bill photo or PDF page 1 using sharp:
 * - PDF page 1 -> rasterized PNG (if supported by libvips)
 * - Auto-rotate via EXIF
 * - Trim outer margins safely
 * - Normalize contrast for better OCR/vision extraction
 * - Resize to max 1600x2260 (A4 aspect)
 */
export async function preprocessBillImage(buffer, mimeType) {
  let pipeline;
  if (mimeType === "application/pdf") {
    try {
      pipeline = sharp(buffer, { density: 180, page: 0 });
      await pipeline.metadata();
    } catch {
      const err = new Error(
        "PDF rendering is not supported on this server. Please upload a screenshot or JPG/PNG photo of the bill. / कृपया PDF का स्क्रीनशॉट या फोटो (JPG/PNG) अपलोड करें।"
      );
      err.status = 400;
      throw err;
    }
  } else {
    pipeline = sharp(buffer);
  }

  // Auto-rotate + resize + normalize contrast
  let cleaned = await pipeline
    .rotate()
    .resize({ width: 1600, height: 2260, fit: "inside", withoutEnlargement: true })
    .normalize()
    .png({ compressionLevel: 8 })
    .toBuffer();

  // Safe margin crop (trim); ignore if image is uniform
  try {
    const trimmed = await sharp(cleaned).trim({ threshold: 12 }).png().toBuffer();
    const meta = await sharp(trimmed).metadata();
    if (meta.width >= 200 && meta.height >= 200) {
      cleaned = trimmed;
    }
  } catch {
    // Keep untrimmed buffer
  }

  const finalMeta = await sharp(cleaned).metadata();
  return {
    buffer: cleaned,
    width: finalMeta.width || 800,
    height: finalMeta.height || 1130,
  };
}

/**
 * Crops a percentage bounding box { x, y, w, h } (0-100) from a cleaned image buffer.
 */
export async function cropBoundingBox(imageBuffer, box) {
  if (!box || box.w <= 0 || box.h <= 0) return null;
  const meta = await sharp(imageBuffer).metadata();
  const imgW = meta.width || 0;
  const imgH = meta.height || 0;
  if (!imgW || !imgH) return null;

  const left = Math.max(0, Math.min(imgW - 2, Math.round((box.x / 100) * imgW)));
  const top = Math.max(0, Math.min(imgH - 2, Math.round((box.y / 100) * imgH)));
  const width = Math.max(10, Math.min(imgW - left, Math.round((box.w / 100) * imgW)));
  const height = Math.max(10, Math.min(imgH - top, Math.round((box.h / 100) * imgH)));

  return sharp(imageBuffer)
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
}

/**
 * Extracts the most prominent non-neutral (accent) hex color from an image buffer using sharp.
 * Used to match the uploaded bill's brand color without copying any text/data.
 */
export async function extractDominantAccentColor(imageBuffer) {
  try {
    const { data, info } = await sharp(imageBuffer)
      .resize(80, 80, { fit: "inside" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const buckets = new Map();
    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      // Skip near-white, near-black, and gray pixels
      if (max < 40 || min > 215 || sat < 0.25) continue;
      // Quantize to 16-step buckets
      const qr = Math.round(r / 16) * 16;
      const qg = Math.round(g / 16) * 16;
      const qb = Math.round(b / 16) * 16;
      const key = `${Math.min(255, qr)},${Math.min(255, qg)},${Math.min(255, qb)}`;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }

    if (!buckets.size) return "#0f766e";
    let bestKey = "";
    let bestCount = 0;
    for (const [k, c] of buckets.entries()) {
      if (c > bestCount) {
        bestCount = c;
        bestKey = k;
      }
    }
    const [r, g, b] = bestKey.split(",").map(Number);
    const toHex = (n) => n.toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  } catch {
    return "#0f766e";
  }
}
