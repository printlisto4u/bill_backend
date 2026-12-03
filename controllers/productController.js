import * as XLSX from "xlsx";
import Product from "../models/Product.js";
import { logAudit } from "../services/auditService.js";
import { toPaise } from "../utils/money.js";

const SAMPLE_CSV = [
  "name,nameHindi,code,category,hsn,unit,rate,gstPercent,taxIncl",
  '"A4 Printing Paper (75 GSM)","ए4 प्रिंटिंग पेपर","PPR-A4","Stationery","4802","Ream",260,12,no',
  '"Spiral Binding","स्पाइरल बाइंडिंग","BND-01","Printing","4901","Nos",40,18,yes',
  '"Toor Dal (1 Kg)","तूर दाल (1 किलो)","KIR-01","Kirana","0713","Kg",145,0,no',
].join("\n");

export async function listProducts(req, res, next) {
  try {
    const q = String(req.query.q || "").trim();
    const category = String(req.query.category || "").trim();
    const { page, limit, paginated } = req.query;
    const filter = { ...req.shopFilter };
    if (category && category !== "all") {
      filter.category = category;
    }
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { nameHindi: rx }, { code: rx }, { category: rx }];
    }

    if (paginated === "true" || page !== undefined) {
      const pageNum = Math.max(1, parseInt(page || "1", 10));
      const limitNum = Math.min(100, Math.max(5, parseInt(limit || "25", 10)));
      const skip = (pageNum - 1) * limitNum;
      const [items, total] = await Promise.all([
        Product.find(filter).sort({ sortOrder: 1, name: 1 }).skip(skip).limit(limitNum),
        Product.countDocuments(filter),
      ]);
      return res.json({
        items,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      });
    }

    const products = await Product.find(filter).sort({ sortOrder: 1, name: 1 });
    res.json(products);
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteProducts(req, res, next) {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length) return res.status(400).json({ error: "No products selected" });
    const result = await Product.updateMany(
      { _id: { $in: ids }, ...req.shopFilter },
      { $set: { deletedAt: new Date() } }
    );
    res.json({ ok: true, deletedCount: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const product = await Product.create({
      ...req.body,
      shopId: req.auth.shopId,
      deletedAt: null,
    });
    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "create",
      entityType: "product",
      entityId: product._id,
      details: { name: product.name },
    });
    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const update = { ...req.body };
    delete update.shopId;
    delete update.deletedAt;

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, ...req.shopFilter },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ error: "Product not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "product",
      entityId: product._id,
    });
    res.json(product);
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, ...req.shopFilter },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
    if (!product) return res.status(404).json({ error: "Product not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "delete",
      entityType: "product",
      entityId: product._id,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export function downloadSampleCsv(_req, res) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="sample-products.csv"');
  res.send("\uFEFF" + SAMPLE_CSV);
}

export async function importProducts(req, res, next) {
  try {
    let rows = [];
    if (req.file) {
      const wb = XLSX.read(req.file.buffer, { type: "buffer" });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) {
        return res.status(400).json({ error: "Uploaded file has no sheets" });
      }
      rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });
    } else if (typeof req.body?.csvText === "string") {
      const wb = XLSX.read(req.body.csvText, { type: "string" });
      const sheetName = wb.SheetNames[0];
      rows = sheetName ? XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" }) : [];
    } else {
      return res.status(400).json({ error: "Upload a CSV/Excel file or provide csvText" });
    }

    if (!rows.length) {
      return res.status(400).json({ error: "No product rows found in file" });
    }

    const validDocs = [];
    const errors = [];
    const ALLOWED_GST = [0, 5, 12, 18, 28];

    rows.forEach((raw, index) => {
      const rowNum = index + 2; // 1-indexed + header row
      const norm = {};
      for (const [k, v] of Object.entries(raw)) {
        norm[String(k).trim().toLowerCase().replace(/[^a-z]/g, "")] = String(v ?? "").trim();
      }

      const name = norm.name || norm.item || norm.description || "";
      if (!name) {
        errors.push({ row: rowNum, message: "Missing product name" });
        return;
      }

      const rawRate = (norm.rate || norm.price || "0").replace(/,/g, "");
      if (rawRate !== "" && isNaN(Number(rawRate))) {
        errors.push({ row: rowNum, message: `Invalid rate "${rawRate}"` });
        return;
      }
      const ratePaise = toPaise(rawRate || "0");
      if (ratePaise < 0) {
        errors.push({ row: rowNum, message: "Rate cannot be negative" });
        return;
      }

      const rawGst = (norm.gstpercent || norm.gst || "0").replace("%", "");
      const gstNum = rawGst === "" ? 0 : Number(rawGst);
      if (isNaN(gstNum) || !ALLOWED_GST.includes(gstNum)) {
        errors.push({
          row: rowNum,
          message: `Invalid GST "${rawGst}". Allowed: 0, 5, 12, 18, 28`,
        });
        return;
      }

      const taxIncl = /^(y|yes|true|1|haan|हाँ)$/i.test(norm.taxincl || norm.inclusive || "");

      validDocs.push({
        shopId: req.auth.shopId,
        name,
        nameHindi: norm.namehindi || norm.hindi || "",
        code: norm.code || norm.sku || "",
        category: norm.category || "General",
        hsn: norm.hsn || norm.sac || "",
        unit: norm.unit || "Nos",
        rate: ratePaise,
        gstPercent: gstNum,
        taxIncl,
        sortOrder: index + 1,
        deletedAt: null,
      });
    });

    const inserted = validDocs.length ? await Product.insertMany(validDocs) : [];

    res.status(inserted.length ? 201 : 400).json({
      importedCount: inserted.length,
      errorCount: errors.length,
      errors,
      products: inserted,
    });
  } catch (err) {
    next(err);
  }
}
