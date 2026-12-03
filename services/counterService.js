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
 */
export async function getNextInvoiceNumber(shopId, series = "INV") {
  const doc = await Counter.findOneAndUpdate(
    { shopId, series },
    { $inc: { lastNumber: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const number = doc.lastNumber;
  const invoiceNumber = `${series}-${String(number).padStart(4, "0")}`;
  return { series, number, invoiceNumber };
}
