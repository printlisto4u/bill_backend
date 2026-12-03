import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_OVERLAY_FIELDS,
  extractBillLayoutWithRetry,
  mapVisionToBillSettings,
  scaleOverlayCoords,
  visionExtractionSchema,
} from "../services/visionService.js";
import { signAssetUrl, verifySignedAssetQuery } from "../services/signedUrlService.js";
import { listTemplates, serveSignedAsset } from "../controllers/templateController.js";
import BillTemplate from "../models/BillTemplate.js";

describe("Copy My Bill — Vision Zod validation & fallback", () => {
  it("validates valid AI layout JSON and maps to billSettings", () => {
    const raw = {
      shopName: "Sharma Kirana",
      accentColor: "#c62828",
      headerLayout: "banner",
      hasHsnColumn: true,
      hasGstColumn: true,
      language: "mixed",
      terms: ["1. No return"],
    };
    const parsed = visionExtractionSchema.parse(raw);
    expect(parsed.shopName).toBe("Sharma Kirana");

    const settings = mapVisionToBillSettings(parsed, { logoUrl: "/uploads/logo.png" });
    expect(settings.preset).toBe("glam_po");
    expect(settings.printLanguage).toBe("both");
    expect(settings.logoUrl).toBe("/uploads/logo.png");
  });

  it("retries once on invalid AI output then falls back to Mode A (overlay)", async () => {
    const badProvider = {
      extractLayout: vi.fn().mockResolvedValue({ accentColor: "not-a-hex" }),
    };

    const result = await extractBillLayoutWithRetry(badProvider, Buffer.from("img"));
    expect(badProvider.extractLayout).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(false);
    expect(result.fallbackMode).toBe("overlay");
  });
});

describe("Overlay coordinate scaling across A4 and A5", () => {
  it("scales percentage coordinates accurately to A4 and A5 dimensions", () => {
    const a4 = scaleOverlayCoords(DEFAULT_OVERLAY_FIELDS, "A4");
    const a5 = scaleOverlayCoords(DEFAULT_OVERLAY_FIELDS, "A5");

    const totalA4 = a4.find((f) => f.key === "total");
    const totalA5 = a5.find((f) => f.key === "total");

    expect(totalA4.px.left).toBe(Math.round((totalA4.xPct / 100) * 595));
    expect(totalA5.px.left).toBe(Math.round((totalA5.xPct / 100) * 420));
    expect(totalA4.px.top).toBe(Math.round((totalA4.yPct / 100) * 842));
    expect(totalA5.px.top).toBe(Math.round((totalA5.yPct / 100) * 595));
  });
});

describe("Tenant isolation on uploads & templates", () => {
  it("verifies signed asset URLs and rejects cross-shop tampering", () => {
    const signed = signAssetUrl("templates/shop_1/cleaned.png", "shop_1", 600);
    const url = new URL(`http://localhost${signed}`);
    const query = Object.fromEntries(url.searchParams.entries());

    expect(verifySignedAssetQuery(query)).toBe(true);
    expect(verifySignedAssetQuery({ ...query, shopId: "shop_2" })).toBe(false);
  });

  it("rejects serveSignedAsset when path belongs to another shop", async () => {
    const signed = signAssetUrl("templates/shop_2/cleaned.png", "shop_1", 600);
    const url = new URL(`http://localhost${signed}`);
    const query = Object.fromEntries(url.searchParams.entries());

    const res = { statusCode: 200, body: null };
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (d) => { res.body = d; return res; };

    await serveSignedAsset({ query }, res, vi.fn());
    expect(res.statusCode).toBe(403);
  });

  it("scopes listTemplates strictly by req.shopFilter", async () => {
    const sortMock = vi.fn().mockResolvedValue([]);
    const findSpy = vi.spyOn(BillTemplate, "find").mockReturnValue({ sort: sortMock });

    const req = { shopFilter: { shopId: "shop_xyz", deletedAt: null } };
    const res = { json: vi.fn() };

    await listTemplates(req, res, vi.fn());
    expect(findSpy).toHaveBeenCalledWith({ shopId: "shop_xyz", deletedAt: null });

    vi.restoreAllMocks();
  });
});
