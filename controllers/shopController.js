import Shop from "../models/Shop.js";
import Product from "../models/Product.js";
import Customer from "../models/Customer.js";
import { GLAM_SUGGA_4PAGE_PRODUCTS, GLAM_SUGGA_1PAGE_LINES } from "../seedData.js";
import { toPaise } from "../utils/money.js";
import { logAudit } from "../services/auditService.js";
import { uploadImageBuffer } from "../services/storageService.js";

export async function getShop(req, res, next) {
  try {
    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    if (!shop) return res.status(404).json({ error: "Shop not found" });
    res.json(shop);
  } catch (err) {
    next(err);
  }
}

export async function updateShop(req, res, next) {
  try {
    const update = { ...req.body };
    delete update._id;
    delete update.plan;
    delete update.deletedAt;

    const shop = await Shop.findOneAndUpdate(
      { _id: req.auth.shopId, deletedAt: null },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "shop",
      entityId: shop._id,
      details: { fields: Object.keys(update) },
    });

    res.json(shop);
  } catch (err) {
    next(err);
  }
}

export async function updateBillSettings(req, res, next) {
  try {
    const { billSettings, onboardingCompleted } = req.body;
    const setObj = { billSettings };
    if (typeof onboardingCompleted === "boolean") {
      setObj.onboardingCompleted = onboardingCompleted;
    }

    const shop = await Shop.findOneAndUpdate(
      { _id: req.auth.shopId, deletedAt: null },
      { $set: setObj },
      { new: true, runValidators: true }
    );
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "shop",
      entityId: shop._id,
      details: { billSettingsPreset: billSettings?.preset },
    });

    res.json(shop);
  } catch (err) {
    next(err);
  }
}

export async function uploadShopAsset(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image file uploaded" });
    }
    const { url, provider } = await uploadImageBuffer(req.file.buffer, {
      folder: `shops/${req.auth.shopId}`,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
    });
    res.json({ url, provider });
  } catch (err) {
    next(err);
  }
}

export async function seedGlamSuggaPreset(req, res, next) {
  try {
    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    // Merge unique products from 4-page & 1-page Glam Sugga catalogs
    const combined = [...GLAM_SUGGA_4PAGE_PRODUCTS, ...GLAM_SUGGA_1PAGE_LINES];
    let addedProducts = 0;
    for (let i = 0; i < combined.length; i++) {
      const item = combined[i];
      const exists = await Product.findOne({
        shopId: req.auth.shopId,
        name: item.name,
        deletedAt: null,
      });
      if (!exists) {
        await Product.create({
          shopId: req.auth.shopId,
          name: item.name,
          code: item.code || "",
          category: item.category || "General",
          hsn: item.hsn || "8415",
          unit: item.unit || "Nos",
          rate: toPaise(item.rate || 0),
          gstPercent: item.gst ?? 18,
          taxIncl: Boolean(item.taxIncl),
          sortOrder: i + 1,
          deletedAt: null,
        });
        addedProducts += 1;
      }
    }

    // Seed Rasan Agro customer if not present
    const custExists = await Customer.findOne({
      shopId: req.auth.shopId,
      name: /Rasan Agro/i,
      deletedAt: null,
    });
    if (!custExists) {
      await Customer.create({
        shopId: req.auth.shopId,
        name: "Rasan Agro Private Limited",
        phone: "7004249489",
        address: "Barkagaon, Muzaffarpur – 843109, Bihar, India",
        gstin: "10AAJCR6026M1ZC",
        state: "Bihar",
        stateCode: "10",
        deletedAt: null,
      });
    }

    const existingSettings = shop.billSettings?.toObject
      ? shop.billSettings.toObject()
      : shop.billSettings || {};

    shop.gstEnabled = true;
    if (!shop.gstin) shop.gstin = "10CCSPK6392R2ZP";
    if (!shop.state) shop.state = "Bihar";
    if (!shop.stateCode) shop.stateCode = "10";
    if (!shop.address) {
      shop.address = "Boring Canal Road, Beside S.K. Puri Park, Patna – 800001, Bihar, India";
    }

    shop.billSettings = {
      ...existingSettings,
      preset: "detailed_4page_po",
      accentColor: "#006837",
      secondaryColor: "#e8f5e9",
      paperSize: "A4",
      printLanguage: "en",
      columns: { hsn: true, discount: false, gst: true, unit: true },
      columnLabels: {
        sno: "Sr.",
        item: "Description",
        hsn: "HSN/SAC",
        qty: "Qty",
        unit: "UoM",
        rate: "Unit Rate (₹)",
        gst: "GST %",
        amount: "Amount (₹)",
      },
      fieldLabels: {
        billNo: "PO Number",
        date: "PO Date",
        customer: "BUYER / BILL TO",
        mobile: "Contact",
        address: "Site / Address",
        subtotal: "Total (Taxable Value)",
        grandTotal: "TOTAL PURCHASE ORDER VALUE",
      },
      customFields: [
        { key: "PO Type", value: "Capital Goods (Supply + Installation)" },
        { key: "Revision No.", value: "R0 (Original)" },
        { key: "Price Basis", value: "F.O.R. Project Site" },
        { key: "Supply Type", value: "Intra-State – CGST + SGST" },
      ],
      bank: {
        beneficiary: "GLAM SUGGA ENTERPRISES",
        bankName: "ICICI Bank",
        accountNumber: "634905500601",
        ifsc: "ICIC0006349",
      },
      signatories: [
        { role: "Prepared by", dept: "Purchase", name: "", signatureUrl: "" },
        { role: "Checked by", dept: "Accounts & Finance", name: "", signatureUrl: "" },
        { role: "Approved by", dept: "Director / Authorised Signatory", name: "", signatureUrl: "" },
      ],
      extraPages: [
        {
          title: "2. COMMERCIAL TERMS",
          content:
            "3.1 Price: Firm and fixed until completion of the order, F.O.R. project site.\n3.2 Taxes: CGST @ 9% + SGST @ 9% as shown.\n3.3 Delivery: Complete Part A equipment to be delivered at site within 4 weeks.\n3.6 Warranty: 12 months from commissioning or 18 months from supply.",
        },
        {
          title: "3. DOCUMENTS TO ACCOMPANY DISPATCH & VENDOR BANK DETAILS",
          content:
            "• Tax invoice quoting PO number, HSN/SAC code and GST rate.\n• E-way bill, delivery challan and Lorry Receipt (LR) with vehicle number.\n• Packing list with model numbers and serial numbers.\n• Manufacturer warranty cards and test certificates.",
        },
        {
          title: "4. GENERAL TERMS & VENDOR ACCEPTANCE",
          content:
            "7.1 Acceptance: Return duplicate copy signed and stamped within 7 days.\n7.16 Governing Law & Disputes: Subject to local jurisdiction.\n\nVENDOR'S ACCEPTANCE:\nWe hereby accept this Purchase Order together with all its terms and conditions.",
        },
      ],
    };

    await shop.save();

    res.json({ ok: true, addedProducts, shop });
  } catch (err) {
    next(err);
  }
}
