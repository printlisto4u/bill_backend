import mongoose from "mongoose";

const invoiceItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    name: { type: String, required: true, trim: true },
    nameHindi: { type: String, default: "" },
    code: { type: String, default: "" },
    category: { type: String, default: "" },
    hsn: { type: String, default: "" },
    unit: { type: String, default: "Nos" },
    qty: { type: Number, default: 1 },
    rate: { type: Number, default: 0 }, // integer paise
    costPrice: { type: Number, default: 0 }, // integer paise
    discPercent: { type: Number, default: 0 },
    gstPercent: { type: Number, default: 0 },
    taxIncl: { type: Boolean, default: false },
    taxable: { type: Number, default: 0 }, // integer paise
    taxAmount: { type: Number, default: 0 }, // integer paise
    total: { type: Number, default: 0 }, // integer paise
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    series: { type: String, default: "INV", trim: true },
    number: { type: Number, required: true },
    invoiceNumber: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["gst_invoice", "simple_bill", "quotation", "purchase_order", "credit_note"],
      default: "simple_bill",
    },
    date: { type: Date, default: Date.now },
    billMonth: { type: String, default: () => new Date().toISOString().slice(0, 7), trim: true }, // YYYY-MM
    dueDate: { type: Date, default: null },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
    },
    customerSnapshot: {
      name: { type: String, default: "Walk-in Customer" },
      phone: { type: String, default: "" },
      address: { type: String, default: "" },
      gstin: { type: String, default: "" },
      state: { type: String, default: "" },
      stateCode: { type: String, default: "" },
    },
    items: { type: [invoiceItemSchema], default: [] },
    subtotal: { type: Number, default: 0 }, // integer paise
    discountTotal: { type: Number, default: 0 }, // integer paise
    billDiscount: { type: Number, default: 0 }, // integer paise
    taxBreakdown: {
      cgst: { type: Number, default: 0 }, // integer paise
      sgst: { type: Number, default: 0 }, // integer paise
      igst: { type: Number, default: 0 }, // integer paise
      totalTax: { type: Number, default: 0 }, // integer paise
    },
    taxMode: {
      type: String,
      enum: ["auto", "cgst_sgst", "igst"],
      default: "auto",
    },
    total: { type: Number, default: 0 }, // integer paise
    paid: { type: Number, default: 0 }, // integer paise
    balance: { type: Number, default: 0 }, // integer paise
    status: {
      type: String,
      enum: ["paid", "partial", "pending", "overdue", "cancelled"],
      default: "pending",
    },
    isFinalized: { type: Boolean, default: false },
    cancelledAt: { type: Date, default: null },
    creditNoteForId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: null },
    customFields: {
      type: [{ key: String, value: String }],
      default: [],
    },
    notes: { type: String, default: "" },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

invoiceSchema.index({ shopId: 1, date: -1 });
invoiceSchema.index({ shopId: 1, billMonth: 1 });
invoiceSchema.index({ shopId: 1, status: 1 });
invoiceSchema.index({ shopId: 1, customerId: 1 });
invoiceSchema.index({ shopId: 1, series: 1, number: 1 }, { unique: true });

export default mongoose.model("Invoice", invoiceSchema);
