import "dotenv/config";
import { connectDB } from "./config/db.js";
import Shop from "./models/Shop.js";
import User from "./models/User.js";
import Customer from "./models/Customer.js";
import Product from "./models/Product.js";
import Counter from "./models/Counter.js";
import Invoice from "./models/Invoice.js";
import { computeInvoicePaise } from "./utils/money.js";

export const STAR_COMPOSER_PHONE = "9334918097";

export async function seedStarComposer() {
  // Drop stale legacy index if present on users collection so phone-based users can be created
  try {
    const indexes = await User.collection.indexes();
    if (indexes.some((ix) => ix.name === "idx_users_tenant_email_unique")) {
      await User.collection.dropIndex("idx_users_tenant_email_unique");
      console.log("Dropped stale legacy index: idx_users_tenant_email_unique");
    }
  } catch (e) {
    console.warn("Index check warning:", e.message);
  }

  const billSettings = {
    preset: "star_printing",
    secondaryPhone: "9835227773",
    invoicePrefix: "SCP / 26-27 /",
    logoUrl: "",
    stampUrl: "",
    signatureUrl: "",
    accentColor: "#008fb3",
    secondaryColor: "#e0f7fa",
    fontSize: "md",
    paperSize: "A4",
    printLanguage: "en",
    columns: { hsn: true, discount: false, gst: true, unit: true },
    columnLabels: {
      sno: "SL. NO.",
      hsn: "HSN CODE",
      item: "DESCRIPTION",
      unit: "UNIT",
      qty: "QTY.",
      rate: "RATE (Rs.)",
      amount: "AMOUNT (Rs.)",
    },
    fieldLabels: {},
    customFields: [],
    headerText: "",
    footerText: "",
    terms: [],
    bank: {
      beneficiary: "STAR COMPOSER AND PRINTERS",
      bankName: "CENTRAL BANK OF INDIA",
      accountNumber: "3133497667",
      ifsc: "CBIN0281434",
      branch: "Naya Tola, Patna",
    },
    upiId: "",
    upiName: "STAR COMPOSER AND PRINTERS",
    qrImageUrl: "",
    showUpiQr: false,
    showBankDetails: true,
    showSignature: true,
    showStamp: false,
    signatories: [],
    extraPages: [],
  };

  let user = await User.findOne({ phone: STAR_COMPOSER_PHONE, deletedAt: null });
  let shop;

  const shopPayload = {
    name: "STAR COMPOSER AND PRINTERS",
    tagline: "COMPOSER AND PRINTERS",
    category: "printing",
    phone: STAR_COMPOSER_PHONE,
    email: "starprintingpresspatna@gmail.com",
    address: "KANCHAN BHAWAN, OPP. BANK OF BARODA,\nNAYA TOLA, BARIPATH, PATNA-800004",
    state: "Bihar",
    stateCode: "10",
    gstEnabled: true,
    gstin: "10ACHPI2261C1ZG",
    pan: "ACHPI2261C",
    onboardingCompleted: true,
    billSettings,
    deletedAt: null,
  };

  if (user) {
    shop = await Shop.findOneAndUpdate(
      { _id: user.shopId },
      { $set: shopPayload },
      { new: true }
    );
    if (!shop) {
      shop = await Shop.create(shopPayload);
      user.shopId = shop._id;
    }
    user.name = "Star Composer and Printers";
    user.role = "owner";
    await user.save();
  } else {
    shop = await Shop.create(shopPayload);
    user = await User.create({
      shopId: shop._id,
      phone: STAR_COMPOSER_PHONE,
      name: "Star Composer and Printers",
      role: "owner",
      language: "en",
      deletedAt: null,
    });
  }

  // Upsert customer: Max Health Care Institute Limited
  let customer = await Customer.findOne({
    shopId: shop._id,
    name: "Max Health Care Institute Limited",
    deletedAt: null,
  });
  if (!customer) {
    customer = await Customer.create({
      shopId: shop._id,
      name: "Max Health Care Institute Limited",
      phone: "",
      address: "Saket New Delhi :- 110017",
      gstin: "10FJNPK6277A1ZC",
      state: "Delhi",
      stateCode: "07",
      deletedAt: null,
    });
  } else {
    customer.address = "Saket New Delhi :- 110017";
    customer.gstin = "10FJNPK6277A1ZC";
    customer.state = "Delhi";
    customer.stateCode = "07";
    await customer.save();
  }

  // Upsert product: FLAYER (MULTI COLOR 100 GSM ART PAPER) SIZE A/5
  const prodName = "FLAYER\n(MULTI COLOR 100 GSM ART PAPER)\nSIZE A/5";
  let product = await Product.findOne({
    shopId: shop._id,
    hsn: "9900",
    deletedAt: null,
  });
  if (!product) {
    product = await Product.create({
      shopId: shop._id,
      name: prodName,
      code: "FLYER-A5-100GSM",
      category: "Printing",
      hsn: "9900",
      unit: "PCS",
      rate: 70, // 70 paise (₹0.70) per PCS
      gstPercent: 18,
      taxIncl: false,
      sortOrder: 1,
      deletedAt: null,
    });
  } else {
    product.name = prodName;
    product.rate = 70;
    product.unit = "PCS";
    product.gstPercent = 18;
    await product.save();
  }

  // Ensure counter is at least 74 so next new bill is SCP / 26-27 / 75
  await Counter.findOneAndUpdate(
    { shopId: shop._id, series: "INV" },
    { $max: { lastNumber: 74 } },
    { upsert: true, new: true }
  );

  // Upsert exact seeded TAX INVOICE #74 matching the uploaded PDF
  const rawItems = [
    {
      productId: product._id,
      name: prodName,
      code: "FLYER-A5-100GSM",
      category: "Printing",
      hsn: "9900",
      unit: "PCS",
      qty: 15000,
      rate: 70, // 70 paise -> 15000 * 70 = 1050000 paise = ₹10,500.00
      discPercent: 0,
      gstPercent: 18,
      taxIncl: false,
    },
  ];

  const calc = computeInvoicePaise({
    items: rawItems,
    shopState: shop.state, // Bihar
    customerState: customer.state, // Delhi -> IGST 18% = ₹1,890.00 -> Total ₹12,390.00
    gstEnabled: true,
  });

  const existingInv = await Invoice.findOne({
    shopId: shop._id,
    series: "INV",
    number: 74,
  });

  const invData = {
    shopId: shop._id,
    series: "INV",
    number: 74,
    invoiceNumber: "SCP / 26-27 / 74",
    type: "gst_invoice",
    date: new Date("2026-10-24T00:00:00.000Z"),
    dueDate: null,
    customerId: customer._id,
    customerSnapshot: {
      name: customer.name,
      phone: customer.phone || "",
      address: customer.address,
      gstin: customer.gstin,
      state: customer.state,
      stateCode: customer.stateCode,
    },
    items: calc.items,
    subtotal: calc.subtotal,
    discountTotal: calc.discountTotal,
    billDiscount: 0,
    taxBreakdown: calc.taxBreakdown,
    total: calc.total,
    paid: 0,
    balance: calc.total,
    status: "pending",
    isFinalized: false,
    customFields: [{ key: "Unit Count", value: "1" }],
    notes: "",
    deletedAt: null,
  };

  let invoice;
  if (existingInv) {
    Object.assign(existingInv, invData);
    invoice = await existingInv.save();
  } else {
    invoice = await Invoice.create(invData);
  }

  return { user, shop, customer, product, invoice };
}

if (process.argv[1] && process.argv[1].endsWith("seedStarComposer.js")) {
  connectDB()
    .then(() => seedStarComposer())
    .then(({ user, shop, customer, product, invoice }) => {
      console.log("STAR COMPOSER AND PRINTERS seeded successfully:");
      console.log({
        phone: user.phone,
        shopId: shop._id,
        shopName: shop.name,
        preset: shop.billSettings?.preset,
        customer: customer.name,
        product: product.name.replace(/\n/g, " "),
        invoiceNumber: invoice.invoiceNumber,
        subtotalRupees: invoice.subtotal / 100,
        igstRupees: invoice.taxBreakdown.igst / 100,
        totalRupees: invoice.total / 100,
      });
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed Star Composer failed:", err);
      process.exit(1);
    });
}
