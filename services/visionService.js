import { z } from "zod";
import { env } from "../config/env.js";

const boundingBoxSchema = z
  .object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    w: z.number().min(1).max(100),
    h: z.number().min(1).max(100),
  })
  .nullable()
  .optional();

export const visionExtractionSchema = z.object({
  shopName: z.string().default(""),
  address: z.string().default(""),
  phone: z.string().default(""),
  gstin: z.string().default(""),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0f766e"),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e0f2fe"),
  headerLayout: z.enum(["left_logo", "center", "banner"]).default("left_logo"),
  tableColumns: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
      })
    )
    .default([
      { key: "item", label: "Item" },
      { key: "qty", label: "Qty" },
      { key: "rate", label: "Rate" },
      { key: "amount", label: "Amount" },
    ]),
  hasGstColumn: z.boolean().default(false),
  hasHsnColumn: z.boolean().default(false),
  hasDiscountColumn: z.boolean().default(false),
  hasUnitColumn: z.boolean().default(true),
  footerText: z.string().default("Thank you for your business!"),
  terms: z.array(z.string()).default([]),
  bankDetails: z
    .object({
      bankName: z.string().default(""),
      accountNumber: z.string().default(""),
      ifsc: z.string().default(""),
    })
    .default({}),
  upiId: z.string().default(""),
  logoBox: boundingBoxSchema,
  stampBox: boundingBoxSchema,
  signaturePosition: z.enum(["left", "center", "right"]).default("right"),
  language: z.enum(["en", "hi", "mixed"]).default("mixed"),
  isPrePrintedStationery: z.boolean().default(false),
  recommendedMode: z.enum(["overlay", "smart_rebuild"]).default("smart_rebuild"),
});

export const DEFAULT_OVERLAY_FIELDS = [
  { key: "shopLogo", label: "Shop Logo", pageIndex: 0, xPct: 4, yPct: 3, wPct: 22, hPct: 9, fontSize: 12, align: "left", maskBg: true },
  { key: "shopName", label: "Shop Name", pageIndex: 0, xPct: 27, yPct: 4, wPct: 42, hPct: 7, fontSize: 16, align: "left", maskBg: true },
  { key: "invoiceNumber", label: "Bill No", pageIndex: 0, xPct: 72, yPct: 5, wPct: 24, hPct: 4, fontSize: 11, align: "right", maskBg: true },
  { key: "date", label: "Date", pageIndex: 0, xPct: 72, yPct: 9, wPct: 24, hPct: 4, fontSize: 11, align: "right", maskBg: true },
  { key: "customerName", label: "Customer Name", pageIndex: 0, xPct: 6, yPct: 33, wPct: 42, hPct: 5, fontSize: 12, align: "left", maskBg: true },
  { key: "customerPhone", label: "Customer Phone", pageIndex: 0, xPct: 6, yPct: 39, wPct: 42, hPct: 4, fontSize: 11, align: "left", maskBg: true },
  { key: "itemsTable", label: "Items Table", pageIndex: 0, xPct: 5, yPct: 51, wPct: 90, hPct: 26, fontSize: 11, align: "left", maskBg: true },
  { key: "subtotal", label: "Subtotal", pageIndex: 0, xPct: 70, yPct: 78, wPct: 24, hPct: 4, fontSize: 11, align: "right", maskBg: true },
  { key: "gst", label: "GST", pageIndex: 0, xPct: 70, yPct: 82, wPct: 24, hPct: 4, fontSize: 11, align: "right", maskBg: true },
  { key: "total", label: "Grand Total", pageIndex: 0, xPct: 70, yPct: 86, wPct: 24, hPct: 5, fontSize: 13, align: "right", maskBg: true },
  { key: "totalInWords", label: "Amount in Words", pageIndex: 0, xPct: 6, yPct: 86, wPct: 60, hPct: 5, fontSize: 11, align: "left", maskBg: true },
  { key: "signature", label: "Signature", pageIndex: 0, xPct: 70, yPct: 92, wPct: 24, hPct: 5, fontSize: 11, align: "center", maskBg: true },
];

/**
 * Scales percentage-based overlay coordinates to pixel dimensions for A4 or A5.
 */
export function scaleOverlayCoords(fields, paperSize = "A4") {
  // Base ratios at 72 DPI: A4 = 595x842, A5 = 420x595
  const dims = paperSize === "A5" ? { width: 420, height: 595 } : { width: 595, height: 842 };
  return (fields || []).map((f) => ({
    ...f,
    px: {
      left: Math.round((f.xPct / 100) * dims.width),
      top: Math.round((f.yPct / 100) * dims.height),
      width: Math.round((f.wPct / 100) * dims.width),
      height: Math.round((f.hPct / 100) * dims.height),
    },
  }));
}

const VISION_SYSTEM_PROMPT = `You are a bill/invoice layout extractor for Indian small shops.
Analyze the uploaded bill image and return ONLY a valid JSON object matching this exact schema:
{
  "shopName": string,
  "address": string,
  "phone": string,
  "gstin": string,
  "accentColor": "#RRGGBB",
  "secondaryColor": "#RRGGBB",
  "headerLayout": "left_logo" | "center" | "banner",
  "tableColumns": [{ "key": string, "label": string }],
  "hasGstColumn": boolean,
  "hasHsnColumn": boolean,
  "hasDiscountColumn": boolean,
  "hasUnitColumn": boolean,
  "footerText": string,
  "terms": [string],
  "bankDetails": { "bankName": string, "accountNumber": string, "ifsc": string },
  "upiId": string,
  "logoBox": { "x": 0-100, "y": 0-100, "w": 1-100, "h": 1-100 } | null,
  "stampBox": { "x": 0-100, "y": 0-100, "w": 1-100, "h": 1-100 } | null,
  "signaturePosition": "left" | "center" | "right",
  "language": "en" | "hi" | "mixed",
  "isPrePrintedStationery": boolean,
  "recommendedMode": "overlay" | "smart_rebuild"
}
PRIVACY RULE: Redact and completely IGNORE any customer names, customer phone numbers, and billed item amounts/totals. Extract ONLY the shop's reusable layout and shop details.`;

export class LocalLayoutProvider {
  async extractLayout() {
    return {
      shopName: "",
      address: "",
      phone: "",
      gstin: "",
      accentColor: "#0f766e",
      secondaryColor: "#e0f2fe",
      headerLayout: "left_logo",
      tableColumns: [
        { key: "item", label: "Item / सामान" },
        { key: "hsn", label: "HSN" },
        { key: "qty", label: "Qty" },
        { key: "unit", label: "Unit" },
        { key: "rate", label: "Rate" },
        { key: "gst", label: "GST%" },
        { key: "amount", label: "Amount" },
      ],
      hasGstColumn: true,
      hasHsnColumn: true,
      hasDiscountColumn: false,
      hasUnitColumn: true,
      footerText: "Thank you for your business! / आपके व्यापार के लिए धन्यवाद!",
      terms: [
        "1. Goods once sold will not be taken back.",
        "2. Subject to local jurisdiction.",
      ],
      bankDetails: { bankName: "", accountNumber: "", ifsc: "" },
      upiId: "",
      logoBox: null,
      stampBox: null,
      signaturePosition: "right",
      language: "mixed",
      isPrePrintedStationery: false,
      recommendedMode: "overlay",
    };
  }
}

export function getVisionProvider() {
  // Runs 100% locally without external AI API calls
  return new LocalLayoutProvider();
}

/**
 * Validates AI output with Zod; retries once on invalid output, then signals fallback to Mode A.
 */
export async function extractBillLayoutWithRetry(provider, imageBuffer) {
  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await provider.extractLayout(imageBuffer);
      const parsed = visionExtractionSchema.parse(raw);
      return { ok: true, data: parsed, attempts: attempt };
    } catch (err) {
      lastError = err;
    }
  }
  return {
    ok: false,
    fallbackMode: "overlay",
    error: lastError?.message || "Invalid AI layout output",
  };
}

/**
 * Maps extracted vision JSON into Shop.billSettings schema, choosing the closest preset.
 */
export function mapVisionToBillSettings(extracted, { logoUrl = "", stampUrl = "" } = {}) {
  let preset = "simple_shop";
  if (extracted.headerLayout === "banner" && extracted.hasHsnColumn) {
    preset = "glam_po";
  } else if ((extracted.terms || []).length >= 4) {
    preset = "detailed_4page_po";
  }

  const printLanguage =
    extracted.language === "mixed" ? "both" : extracted.language === "hi" ? "hi" : "en";

  return {
    preset,
    logoUrl,
    stampUrl,
    accentColor: extracted.accentColor || "#0f766e",
    secondaryColor: extracted.secondaryColor || "#e0f2fe",
    fontSize: "md",
    paperSize: "A4",
    printLanguage,
    columns: {
      hsn: Boolean(extracted.hasHsnColumn),
      discount: Boolean(extracted.hasDiscountColumn),
      gst: Boolean(extracted.hasGstColumn),
      unit: Boolean(extracted.hasUnitColumn),
    },
    footerText: extracted.footerText || "Thank you for your business!",
    terms: extracted.terms?.length ? extracted.terms : [],
    bank: {
      beneficiary: extracted.shopName || "",
      bankName: extracted.bankDetails?.bankName || "",
      accountNumber: extracted.bankDetails?.accountNumber || "",
      ifsc: extracted.bankDetails?.ifsc || "",
    },
    upiId: extracted.upiId || "",
    showUpiQr: Boolean(extracted.upiId),
    showBankDetails: Boolean(extracted.bankDetails?.accountNumber),
    showSignature: true,
    showStamp: Boolean(stampUrl),
  };
}
