import Counter from "../models/Counter.js";

export const SERIES_BY_TYPE = {
  gst_invoice: "INV",
  simple_bill: "BILL",
  quotation: "QTN",
  purchase_order: "PO",
  credit_note: "CN",
};

/**
 * Atomically increments and returns the next invoice number for a shop + series.
 * If customPrefix is provided (e.g. "SCP / 26-27 / "), formats as `${customPrefix}${number}`.
 */
export async function getNextInvoiceNumber(shopId, series = "INV", customPrefix = "") {
  const doc = await Counter.findOneAndUpdate(
    { shopId, series },
    { $inc: { lastNumber: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const number = doc.lastNumber;
  const prefix = String(customPrefix || "").trim();
  const invoiceNumber = prefix
    ? `${prefix}${prefix.endsWith("/") || prefix.endsWith("-") ? " " : ""}${number}`
    : `${series}-${String(number).padStart(4, "0")}`;
  return { series, number, invoiceNumber };
}
