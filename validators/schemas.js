import { z } from "zod";

export const loginSchema = z.object({
  phone: z.string().min(10, "Mobile number is required"),
  shopName: z.string().max(120).optional(),
  language: z.enum(["en", "hi"]).optional(),
  mode: z.enum(["login", "signup"]).optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const languageSchema = z.object({
  language: z.enum(["en", "hi"]),
});

export const billSettingsSchema = z.object({
  preset: z.enum(["simple_shop", "glam_po", "detailed_4page_po", "star_printing"]).optional(),
  secondaryPhone: z.string().optional(),
  invoicePrefix: z.string().optional(),
  logoUrl: z.string().optional(),
  stampUrl: z.string().optional(),
  signatureUrl: z.string().optional(),
  accentColor: z.string().optional(),
  secondaryColor: z.string().optional(),
  fontSize: z.enum(["sm", "md", "lg"]).optional(),
  paperSize: z.enum(["A4", "A5"]).optional(),
  printLanguage: z.enum(["en", "hi", "both"]).optional(),
  columns: z
    .object({
      hsn: z.boolean().optional(),
      discount: z.boolean().optional(),
      gst: z.boolean().optional(),
      unit: z.boolean().optional(),
    })
    .optional(),
  columnLabels: z.record(z.string()).optional(),
  fieldLabels: z.record(z.string()).optional(),
  customFields: z
    .array(z.object({ key: z.string(), value: z.string().optional().default("") }))
    .optional(),
  headerText: z.string().optional(),
  footerText: z.string().optional(),
  terms: z.array(z.string()).optional(),
  bank: z
    .object({
      beneficiary: z.string().optional(),
      bankName: z.string().optional(),
      accountNumber: z.string().optional(),
      ifsc: z.string().optional(),
      branch: z.string().optional(),
    })
    .optional(),
  upiId: z.string().optional(),
  upiName: z.string().optional(),
  qrImageUrl: z.string().optional(),
  showUpiQr: z.boolean().optional(),
  showBankDetails: z.boolean().optional(),
  showSignature: z.boolean().optional(),
  showStamp: z.boolean().optional(),
  signatories: z
    .array(
      z.object({
        role: z.string().optional().default("Authorised Signatory"),
        dept: z.string().optional().default(""),
        name: z.string().optional().default(""),
        signatureUrl: z.string().optional().default(""),
      })
    )
    .optional(),
  extraPages: z
    .array(
      z.object({
        title: z.string().optional().default(""),
        content: z.string().optional().default(""),
      })
    )
    .optional(),
});

export const updateShopSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  tagline: z.string().max(200).optional(),
  category: z.string().max(60).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().max(120).optional(),
  address: z.string().max(400).optional(),
  state: z.string().max(60).optional(),
  stateCode: z.string().max(10).optional(),
  gstEnabled: z.boolean().optional(),
  gstin: z.string().max(20).optional(),
  pan: z.string().max(20).optional(),
  onboardingCompleted: z.boolean().optional(),
  billSettings: billSettingsSchema.optional(),
});

export const updateBillSettingsBodySchema = z.object({
  billSettings: billSettingsSchema,
  onboardingCompleted: z.boolean().optional(),
});

export const customerSchema = z.object({
  name: z.string().min(1, "Customer name is required").max(120),
  phone: z.string().max(20).optional(),
  address: z.string().max(400).optional(),
  gstin: z.string().max(20).optional(),
  state: z.string().max(60).optional(),
  stateCode: z.string().max(10).optional(),
  openingBalance: z.number().int().optional(),
});

export const productSchema = z.object({
  name: z.string().min(1, "Product name is required").max(200),
  nameHindi: z.string().max(200).optional(),
  code: z.string().max(60).optional(),
  category: z.string().max(80).optional(),
  hsn: z.string().max(20).optional(),
  unit: z.string().max(20).optional(),
  rate: z.number().int().min(0, "Rate must be >= 0"),
  costPrice: z.number().int().min(0).optional(),
  gstPercent: z.number().min(0).max(28).optional(),
  taxIncl: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const invoiceItemSchema = z.object({
  productId: z.string().nullable().optional(),
  name: z.string().min(1, "Item name is required"),
  nameHindi: z.string().optional(),
  code: z.string().optional(),
  category: z.string().optional(),
  hsn: z.string().optional(),
  unit: z.string().optional(),
  qty: z.number().positive("Quantity must be > 0"),
  rate: z.number().int().min(0),
  costPrice: z.number().int().min(0).optional(),
  discPercent: z.number().min(0).max(100).optional(),
  gstPercent: z.number().min(0).max(28).optional(),
  taxIncl: z.boolean().optional(),
});

export const invoiceSchema = z.object({
  type: z
    .enum(["gst_invoice", "simple_bill", "quotation", "purchase_order", "credit_note"])
    .optional(),
  date: z.string().optional(),
  billMonth: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  dueDate: z.string().nullable().optional(),
  customerId: z.string().nullable().optional(),
  customerSnapshot: z
    .object({
      name: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      gstin: z.string().optional(),
      state: z.string().optional(),
      stateCode: z.string().optional(),
    })
    .optional(),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
  taxMode: z.enum(["auto", "cgst_sgst", "igst"]).optional(),
  billDiscount: z.number().int().min(0).optional(),
  customFields: z
    .array(z.object({ key: z.string(), value: z.string().optional().default("") }))
    .optional(),
  notes: z.string().max(1000).optional(),
  isFinalized: z.boolean().optional(),
  paid: z.number().int().min(0).optional(),
});
