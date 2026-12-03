import { describe, expect, it, vi } from "vitest";
import Counter from "../models/Counter.js";
import { getNextInvoiceNumber } from "../services/counterService.js";

describe("Atomic invoice numbering concurrency", () => {
  it("issues unique sequential numbers under concurrent calls", async () => {
    let seq = 0;
    vi.spyOn(Counter, "findOneAndUpdate").mockImplementation(async (_filter, update) => {
      expect(update).toEqual({ $inc: { lastNumber: 1 } });
      seq += 1;
      return { lastNumber: seq };
    });

    const results = await Promise.all([
      getNextInvoiceNumber("shop_1", "INV"),
      getNextInvoiceNumber("shop_1", "INV"),
      getNextInvoiceNumber("shop_1", "INV"),
    ]);

    const numbers = results.map((r) => r.invoiceNumber).sort();
    expect(numbers).toEqual(["INV-0001", "INV-0002", "INV-0003"]);

    vi.restoreAllMocks();
  });
});
