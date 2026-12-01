import "dotenv/config";
import { connectDB } from "./config/db.js";
import Company from "./models/Company.js";
import Product from "./models/Product.js";
import Invoice from "./models/Invoice.js";
import { GLAM_SUGGA_SEED, RASAN_AGRO_SEED } from "./seedData.js";

function computeDemoTotal(products, poMeta) {
  let taxable = 0;
  let tax = 0;
  for (const p of products) {
    const gross = (p.demoQty || 1) * (p.rate || 0);
    taxable += gross;
    tax += gross * ((p.gst ?? 18) / 100);
  }
  const partATotal = Math.round(taxable + tax);
  const partB = poMeta.includePartB ? Number(poMeta.partBAmount || 0) : 0;
  return Math.round(partATotal + partB);
}

export async function seedOneCompany(seedBundle, { forceReset = false } = {}) {
  const { company: cData, products: pList, extraInvoices = [] } = seedBundle;
  let company = await Company.findOne({ slug: cData.slug });

  if (company && !forceReset) {
    return { company, created: false };
  }

  if (company && forceReset) {
    await Product.deleteMany({ companyId: company._id });
    await Invoice.deleteMany({ companyId: company._id, isDemoSeed: true });
    Object.assign(company, cData);
    await company.save();
  } else {
    company = await Company.create(cData);
  }

  const createdProducts = await Product.insertMany(
    pList.map((p) => ({ ...p, companyId: company._id }))
  );

  const lines = createdProducts.map((p, idx) => ({
    id: `seed-${idx + 1}`,
    pid: String(p._id),
    name: p.name,
    code: p.code,
    category: p.category,
    categoryKey: p.categoryKey,
    hsn: p.hsn,
    unit: p.unit,
    qty: p.demoQty || 1,
    rate: p.rate,
    disc: 0,
    gst: p.gst,
    taxIncl: !!p.taxIncl,
    italic: !!p.italic,
  }));

  const buyerSnap = {
    name: company.name,
    subtitle: company.subtitle,
    secondaryBrand: company.secondaryBrand,
    secondaryTagline: company.secondaryTagline,
    tagline: company.tagline,
    addr: company.addr,
    shopAddr: company.shopAddr,
    gstin: company.gstin,
    pan: company.pan,
    state: company.state,
    stateCode: company.stateCode,
    phone: company.phone,
    altPhones: company.altPhones,
    email: company.email,
    website: company.website,
    logo: company.logo,
    stampImg: company.stampImg,
    theme: company.theme,
    accent: company.accent,
  };

  // Seed extra secondary invoices first so the primary demo invoice has the latest updatedAt
  for (const extra of extraInvoices) {
    await Invoice.create({
      companyId: company._id,
      templateType: extra.templateType,
      invoiceNumber: extra.invoiceNumber,
      invoiceDate: extra.invoiceDate,
      documentTitle: extra.documentTitle || "PURCHASE ORDER",
      buyer: buyerSnap,
      vendor: extra.vendor || company.defaultVendor,
      consignee: extra.consignee || company.defaultConsignee,
      poMeta: extra.poMeta,
      signatories: company.signatories,
      lines: extra.lines,
      total: extra.total,
      isDemoSeed: true,
    });
  }

  // Primary Demo Seed Invoice (loaded by default — 4-Page PO for Glam Sugga!)
  await Invoice.create({
    companyId: company._id,
    templateType: company.templateType,
    invoiceNumber: company.defaultPoMeta?.poNumber || "PO-001",
    invoiceDate: company.defaultPoMeta?.poDate || new Date().toISOString().slice(0, 10),
    documentTitle: company.templateConfig?.documentTitle || "PURCHASE ORDER",
    buyer: buyerSnap,
    vendor: company.defaultVendor,
    consignee: company.defaultConsignee,
    poMeta: company.defaultPoMeta,
    signatories: company.signatories,
    lines,
    total: computeDemoTotal(pList, company.defaultPoMeta),
    isDemoSeed: true,
  });

  return { company, created: true };
}

export async function ensureSeedData({ forceReset = false } = {}) {
  const gs = await seedOneCompany(GLAM_SUGGA_SEED, { forceReset });
  const ra = await seedOneCompany(RASAN_AGRO_SEED, { forceReset });
  return { glamSugga: gs, rasanAgro: ra };
}

// Allow running directly: `node server/seed.js` or `node server/seed.js --force`
if (process.argv[1] && process.argv[1].endsWith("seed.js")) {
  const force = process.argv.includes("--force");
  connectDB()
    .then(() => ensureSeedData({ forceReset: force }))
    .then((res) => {
      console.log("Seed completed:", {
        glamSugga: { id: res.glamSugga.company._id, created: res.glamSugga.created },
        rasanAgro: { id: res.rasanAgro.company._id, created: res.rasanAgro.created },
      });
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
