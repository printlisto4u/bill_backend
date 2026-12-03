import { describe, expect, it } from "vitest";
import {
  calcLinePaise,
  computeInvoicePaise,
  deriveInvoiceStatus,
  formatINR,
  fromPaise,
  toPaise,
  toWordsEnglish,
  toWordsHindi,
} from "../utils/money.js";

describe("Integer paise helpers", () => {
  it("converts rupees to integer paise without float drift", () => {
    expect(toPaise(19.99)).toBe(1999);
    expect(toPaise("1,234.50")).toBe(123450);
    expect(toPaise("0.10")).toBe(10);
    expect(fromPaise(1999)).toBe(19.99);
  });

  it("formats INR in Indian numbering system", () => {
    expect(formatINR(12345600)).toBe("₹1,23,456");
    expect(formatINR(12345650)).toBe("₹1,23,456.50");
    expect(formatINR(-50000)).toBe("-₹500");
  });
});

describe("GST calculation in paise", () => {
  it("calculates exclusive GST line accurately", () => {
    const res = calcLinePaise(
      { qty: 2, rate: 10000, discPercent: 10, gstPercent: 18, taxIncl: false },
      true
    );
    expect(res.gross).toBe(20000);
    expect(res.discount).toBe(2000);
    expect(res.taxable).toBe(18000);
    expect(res.taxAmount).toBe(3240);
    expect(res.total).toBe(21240);
  });

  it("calculates tax-inclusive GST line accurately", () => {
    const res = calcLinePaise(
      { qty: 1, rate: 11800, discPercent: 0, gstPercent: 18, taxIncl: true },
      true
    );
    expect(res.taxable).toBe(10000);
    expect(res.taxAmount).toBe(1800);
    expect(res.total).toBe(11800);
  });

  it("splits CGST + SGST for intra-state and IGST for inter-state", () => {
    const items = [{ name: "Item A", qty: 1, rate: 10000, gstPercent: 18, taxIncl: false }];
    const intra = computeInvoicePaise({
      items,
      shopState: "Bihar",
      customerState: "Bihar",
      gstEnabled: true,
    });
    expect(intra.intra).toBe(true);
    expect(intra.taxBreakdown).toEqual({ cgst: 900, sgst: 900, igst: 0, totalTax: 1800 });
    expect(intra.total).toBe(11800);

    const inter = computeInvoicePaise({
      items,
      shopState: "Bihar",
      customerState: "Maharashtra",
      gstEnabled: true,
    });
    expect(inter.intra).toBe(false);
    expect(inter.taxBreakdown).toEqual({ cgst: 0, sgst: 0, igst: 1800, totalTax: 1800 });
    expect(inter.total).toBe(11800);
  });

  it("omits GST when gstEnabled is false", () => {
    const res = computeInvoicePaise({
      items: [{ name: "Dal", qty: 2, rate: 14500, gstPercent: 18 }],
      gstEnabled: false,
    });
    expect(res.taxBreakdown.totalTax).toBe(0);
    expect(res.total).toBe(29000);
  });
});

describe("Derived invoice status", () => {
  it("derives paid, partial, pending, overdue, cancelled", () => {
    const past = new Date("2025-01-01");
    const future = new Date("2099-01-01");
    const now = new Date("2026-06-01");

    expect(deriveInvoiceStatus({ total: 10000, paid: 10000, dueDate: past, now })).toBe("paid");
    expect(deriveInvoiceStatus({ total: 10000, paid: 4000, dueDate: future, now })).toBe("partial");
    expect(deriveInvoiceStatus({ total: 10000, paid: 0, dueDate: future, now })).toBe("pending");
    expect(deriveInvoiceStatus({ total: 10000, paid: 0, dueDate: past, now })).toBe("overdue");
    expect(
      deriveInvoiceStatus({ total: 10000, paid: 0, dueDate: past, cancelledAt: now, now })
    ).toBe("cancelled");
  });
});

describe("Total in words (EN & HI)", () => {
  it("converts paise to English and Hindi words", () => {
    expect(toWordsEnglish(125000)).toBe("Rupees One Thousand Two Hundred Fifty Only");
    expect(toWordsHindi(125000)).toBe("एक हज़ार दो सौ पचास रुपये मात्र");
  });
});
