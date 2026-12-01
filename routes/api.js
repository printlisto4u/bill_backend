import express from "express";
import mongoose from "mongoose";
import Company from "../models/Company.js";
import Product from "../models/Product.js";
import Invoice from "../models/Invoice.js";
import { ensureSeedData, seedOneCompany } from "../seed.js";
import { GLAM_SUGGA_SEED, RASAN_AGRO_SEED } from "../seedData.js";

const router = express.Router();

function slugify(str) {
  const base = String(str || "company")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "company"}-${Math.random().toString(36).slice(2, 6)}`;
}

// Health check
router.get("/health", (_req, res) => {
  res.json({
    ok: true,
    dbState: mongoose.connection.readyState,
    dbName: mongoose.connection.name,
  });
});

// Trigger idempotent seed (or force reset via ?force=true)
router.post("/seed", async (req, res, next) => {
  try {
    const forceReset = req.query.force === "true" || req.body?.force === true;
    const result = await ensureSeedData({ forceReset });
    res.json({
      ok: true,
      glamSuggaId: result.glamSugga.company._id,
      rasanAgroId: result.rasanAgro.company._id,
    });
  } catch (err) {
    next(err);
  }
});

/* ===================== COMPANIES ===================== */

router.get("/companies", async (_req, res, next) => {
  try {
    const companies = await Company.find().sort({ isDefault: -1, createdAt: 1 });
    res.json(companies);
  } catch (err) {
    next(err);
  }
});

router.get("/companies/:id", async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ error: "Company not found" });
    res.json(company);
  } catch (err) {
    next(err);
  }
});

router.post("/companies", async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.name || !body.name.trim()) {
      return res.status(400).json({ error: "Company name is required" });
    }

    const templateType = body.templateType || "glam_po";
    const company = await Company.create({
      slug: body.slug || slugify(body.name),
      name: body.name.trim(),
      subtitle: body.subtitle || "",
      secondaryBrand: body.secondaryBrand || "",
      secondaryTagline: body.secondaryTagline || "",
      tagline: body.tagline || "",
      addr: body.addr || "",
      shopAddr: body.shopAddr || body.addr || "",
      gstin: body.gstin || "",
      pan: body.pan || "",
      state: body.state || "Bihar",
      stateCode: body.stateCode || "10",
      phone: body.phone || "",
      altPhones: body.altPhones || "",
      email: body.email || "",
      website: body.website || "",
      logo: body.logo || "",
      stampImg: body.stampImg || "",
      theme: body.theme || (templateType === "glam_po" ? "#c62828" : "#006837"),
      accent: body.accent || (templateType === "glam_po" ? "#b7dde8" : "#f37021"),
      templateType,
      templateConfig: {
        documentTitle: body.templateConfig?.documentTitle || "PURCHASE ORDER",
        tableHeaderBg: body.templateConfig?.tableHeaderBg || "#b7dde8",
        grandTotalBg: body.templateConfig?.grandTotalBg || "#c5e0b4",
        showLetterheadBar: true,
        showSecondaryBrand: !!body.secondaryBrand,
        showFooterStrip: true,
        showStampBox: true,
        currencyCode: "INR",
        totalLabel: "Total For Equipments",
        gstLabel: "GST @ 18%",
        grandTotalLabel: "GRAND TOTAL FOR EQUIPMENTS",
        billingHeader: "BILLING DETAILS :",
        deliveryHeader: "DELIVERY ADDRESS :",
        termsHeader: "Terms & Conditions",
        ...(body.templateConfig || {}),
      },
      bank: body.bank || {
        beneficiary: body.name.trim(),
        bankName: "",
        accountNumber: "",
        ifsc: "",
      },
      defaultVendor: body.defaultVendor || {
        name: "Client / Supplier Name",
        sub: "",
        addr: "",
        gstin: "",
        pan: "",
        state: body.state || "Bihar",
        stateCode: body.stateCode || "10",
        phone: "",
        email: "",
      },
      defaultConsignee: body.defaultConsignee || {
        name: "Delivery Location",
        addr: "",
        contact: "",
      },
      defaultPoMeta: body.defaultPoMeta || {
        poNumber: `PO/${new Date().getFullYear()}/001`,
        poDate: new Date().toISOString().slice(0, 10),
        printedAt: `Printed on ${new Date().toLocaleDateString("en-GB").replace(/\//g, "-")}`,
        topLeftOrg: "",
        topLeftCity: "",
        toHeading: "TO,",
        toParty: "CLIENT / VENDOR NAME",
        subject: "SUBJECT: PURCHASE ORDER / INVOICE",
        sectionRoman: "I",
        equipmentHeading: "ITEMS & SPECIFICATIONS",
        equipmentSubHeading: "PRODUCT DETAILS",
        equipmentIntro: "Supply of items as per the specifications and rates listed below",
        gstRate: 18,
        gstLabel: "GST @ 18%",
        totalLabel: "Sub Total",
        grandTotalLabel: "GRAND TOTAL",
        billingTitle: body.name.trim(),
        billingAddr: body.addr || "",
        billingGst: body.gstin || "",
        billingMob: body.phone || "",
        terms: [
          "1. Payment Terms: 100% Advance along with Purchase Order.",
          "2. Warranty: Standard manufacturer warranty applicable.",
          "3. Taxes: GST @ 18% extra as applicable.",
        ],
        includePartB: false,
        partBAmount: 0,
        partBHsn: "9954",
        partBDesc: "",
        partBExcludes: "",
        poType: "Purchase Order",
        revisionNo: "R0 (Original)",
        project: "Project Name",
        make: "",
        priceBasis: "F.O.R. Site",
        currency: "INR",
        supplyType: "Intra-State – CGST + SGST",
        placeOfSupply: `${body.state || "Bihar"} (State Code: ${body.stateCode || "10"})`,
        offerRef: "",
        offerDate: new Date().toISOString().slice(0, 10),
        annexure: "Annexure 1",
      },
      signatories: body.signatories || [
        {
          id: "sig-1",
          role: "Authorised Signatory",
          dept: body.name.trim(),
          name: "",
          date: new Date().toLocaleDateString("en-GB"),
          sigImg: "",
        },
      ],
    });

    res.status(201).json(company);
  } catch (err) {
    next(err);
  }
});

router.put("/companies/:id", async (req, res, next) => {
  try {
    const allowed = [
      "name",
      "subtitle",
      "secondaryBrand",
      "secondaryTagline",
      "tagline",
      "addr",
      "shopAddr",
      "gstin",
      "pan",
      "state",
      "stateCode",
      "phone",
      "altPhones",
      "email",
      "website",
      "logo",
      "stampImg",
      "theme",
      "accent",
      "templateType",
      "templateConfig",
      "bank",
      "defaultVendor",
      "defaultConsignee",
      "defaultPoMeta",
      "signatories",
    ];
    const update = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) update[k] = req.body[k];
    }

    const company = await Company.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!company) return res.status(404).json({ error: "Company not found" });
    res.json(company);
  } catch (err) {
    next(err);
  }
});

router.delete("/companies/:id", async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ error: "Company not found" });
    await Product.deleteMany({ companyId: company._id });
    await Invoice.deleteMany({ companyId: company._id });
    await company.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/companies/:id/reset-seed", async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ error: "Company not found" });

    let bundle = null;
    if (company.seedKey === "glam-sugga" || company.slug === "glam-sugga-enterprises") {
      bundle = GLAM_SUGGA_SEED;
    } else if (company.seedKey === "rasan-agro" || company.slug === "rasan-agro-private-limited") {
      bundle = RASAN_AGRO_SEED;
    } else {
      return res.status(400).json({ error: "Only seeded companies can be reset to demo defaults" });
    }

    const result = await seedOneCompany(bundle, { forceReset: true });
    res.json({ ok: true, company: result.company });
  } catch (err) {
    next(err);
  }
});

/* ===================== PRODUCTS ===================== */

router.get("/companies/:companyId/products", async (req, res, next) => {
  try {
    const products = await Product.find({ companyId: req.params.companyId }).sort({
      sortOrder: 1,
      createdAt: 1,
    });
    res.json(products);
  } catch (err) {
    next(err);
  }
});

router.post("/companies/:companyId/products", async (req, res, next) => {
  try {
    const { companyId } = req.params;
    if (Array.isArray(req.body)) {
      const docs = await Product.insertMany(
        req.body.map((p, i) => ({
          ...p,
          _id: undefined,
          companyId,
          sortOrder: p.sortOrder ?? i + 1,
        }))
      );
      return res.status(201).json(docs);
    }
    const product = await Product.create({
      ...req.body,
      _id: undefined,
      companyId,
    });
    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
});

router.put("/companies/:companyId/products/replace", async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const list = Array.isArray(req.body) ? req.body : req.body.products || [];
    await Product.deleteMany({ companyId });
    const docs = list.length
      ? await Product.insertMany(
          list.map((p, i) => ({
            ...p,
            _id: undefined,
            companyId,
            sortOrder: p.sortOrder ?? i + 1,
          }))
        )
      : [];
    res.json(docs);
  } catch (err) {
    next(err);
  }
});

router.put("/products/:id", async (req, res, next) => {
  try {
    const update = { ...req.body };
    delete update._id;
    delete update.companyId;
    const product = await Product.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  } catch (err) {
    next(err);
  }
});

router.delete("/products/:id", async (req, res, next) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Product not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ===================== INVOICES / PURCHASE ORDERS ===================== */

router.get("/companies/:companyId/invoices", async (req, res, next) => {
  try {
    const invoices = await Invoice.find({ companyId: req.params.companyId }).sort({
      updatedAt: -1,
    });
    res.json(invoices);
  } catch (err) {
    next(err);
  }
});

router.get("/invoices/:id", async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

router.post("/companies/:companyId/invoices", async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const body = req.body || {};
    const invoice = await Invoice.create({
      companyId,
      templateType: body.templateType || "glam_po",
      invoiceNumber: body.invoiceNumber || body.poMeta?.poNumber || "",
      invoiceDate: body.invoiceDate || body.poMeta?.poDate || "",
      documentTitle: body.documentTitle || "PURCHASE ORDER",
      buyer: body.buyer || {},
      vendor: body.vendor || {},
      consignee: body.consignee || {},
      poMeta: body.poMeta || {},
      signatories: body.signatories || [],
      lines: body.lines || [],
      total: Number(body.total) || 0,
      isDemoSeed: false,
    });
    res.status(201).json(invoice);
  } catch (err) {
    next(err);
  }
});

router.put("/invoices/:id", async (req, res, next) => {
  try {
    const body = { ...req.body };
    delete body._id;
    delete body.companyId;
    if (body.poMeta?.poNumber && !body.invoiceNumber) {
      body.invoiceNumber = body.poMeta.poNumber;
    }
    if (body.poMeta?.poDate && !body.invoiceDate) {
      body.invoiceDate = body.poMeta.poDate;
    }
    const invoice = await Invoice.findByIdAndUpdate(req.params.id, { $set: body }, { new: true });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

router.delete("/invoices/:id", async (req, res, next) => {
  try {
    const deleted = await Invoice.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Invoice not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
