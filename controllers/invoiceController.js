import Customer from "../models/Customer.js";
import Invoice from "../models/Invoice.js";
import Shop from "../models/Shop.js";
import { logAudit } from "../services/auditService.js";
import { getNextInvoiceNumber, SERIES_BY_TYPE } from "../services/counterService.js";
import { computeInvoicePaise, deriveInvoiceStatus } from "../utils/money.js";

export async function listInvoices(req, res, next) {
  try {
    const filter = { ...req.shopFilter };
    const { q, status, type, year, month, from, to, page, limit, paginated } = req.query;

    if (status && status !== "all") filter.status = status;
    if (type && type !== "all") filter.type = type;

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [y, m] = month.split("-").map(Number);
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { billMonth: month },
          {
            date: {
              $gte: new Date(Date.UTC(y, m - 1, 1)),
              $lt: new Date(Date.UTC(y, m, 1)),
            },
          },
        ],
      });
    } else if (year && year !== "all" && /^\d{4}$/.test(String(year))) {
      const y = Number(year);
      if (month && month !== "all" && /^\d{1,2}$/.test(String(month))) {
        const m = Number(month);
        const ym = `${y}-${String(m).padStart(2, "0")}`;
        filter.$and = filter.$and || [];
        filter.$and.push({
          $or: [
            { billMonth: ym },
            {
              date: {
                $gte: new Date(Date.UTC(y, m - 1, 1)),
                $lt: new Date(Date.UTC(y, m, 1)),
              },
            },
          ],
        });
      } else {
        filter.$and = filter.$and || [];
        filter.$and.push({
          $or: [
            { billMonth: new RegExp(`^${y}-`) },
            {
              date: {
                $gte: new Date(Date.UTC(y, 0, 1)),
                $lt: new Date(Date.UTC(y + 1, 0, 1)),
              },
            },
          ],
        });
      }
    } else if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = new Date(from);
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    if (q && String(q).trim()) {
      const rx = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { invoiceNumber: rx },
        { "customerSnapshot.name": rx },
        { "customerSnapshot.phone": rx },
      ];
    }

    if (paginated === "true" || page !== undefined) {
      const pageNum = Math.max(1, parseInt(page || "1", 10));
      const limitNum = Math.min(100, Math.max(5, parseInt(limit || "20", 10)));
      const skip = (pageNum - 1) * limitNum;

      const [items, total] = await Promise.all([
        Invoice.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limitNum),
        Invoice.countDocuments(filter),
      ]);

      return res.json({
        items,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      });
    }

    const invoices = await Invoice.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .limit(100);
    res.json(invoices);
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteInvoices(req, res, next) {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length) return res.status(400).json({ error: "No invoices selected" });

    const result = await Invoice.updateMany(
      {
        _id: { $in: ids },
        ...req.shopFilter,
      },
      { $set: { deletedAt: new Date() } }
    );

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "delete",
      entityType: "invoice",
      details: { bulkIdsCount: ids.length, deletedCount: result.modifiedCount },
    });

    res.json({ ok: true, deletedCount: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

export async function getInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    res.json(invoice);
  } catch (err) {
    next(err);
  }
}

async function resolveCustomerSnapshot(shopId, customerId, fallbackSnapshot = {}) {
  if (customerId) {
    const cust = await Customer.findOne({ _id: customerId, shopId, deletedAt: null });
    if (!cust) {
      const err = new Error("Customer not found in your shop");
      err.status = 404;
      throw err;
    }
    return {
      customerId: cust._id,
      customerSnapshot: {
        name: cust.name,
        phone: cust.phone || "",
        address: cust.address || "",
        gstin: cust.gstin || "",
        state: cust.state || "",
        stateCode: cust.stateCode || "",
      },
    };
  }
  return {
    customerId: null,
    customerSnapshot: {
      name: fallbackSnapshot?.name?.trim() || "Walk-in Customer",
      phone: fallbackSnapshot?.phone || "",
      address: fallbackSnapshot?.address || "",
      gstin: fallbackSnapshot?.gstin || "",
      state: fallbackSnapshot?.state || "",
      stateCode: fallbackSnapshot?.stateCode || "",
    },
  };
}

export async function createInvoice(req, res, next) {
  try {
    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    if (!shop) return res.status(404).json({ error: "Shop not found" });

    const {
      type = shop.gstEnabled ? "gst_invoice" : "simple_bill",
      date,
      billMonth,
      dueDate,
      customerId,
      customerSnapshot: rawSnap,
      items = [],
      taxMode = "auto",
      billDiscount = 0,
      customFields = [],
      notes = "",
      paid = 0,
    } = req.body;

    const { customerId: resolvedCustId, customerSnapshot } = await resolveCustomerSnapshot(
      req.auth.shopId,
      customerId,
      rawSnap
    );

    const gstApplies =
      type === "gst_invoice" || (type !== "simple_bill" && shop.gstEnabled);

    const calc = computeInvoicePaise({
      items,
      shopState: shop.state,
      customerState: customerSnapshot.state,
      shopStateCode: shop.stateCode,
      customerStateCode: customerSnapshot.stateCode,
      taxMode,
      gstEnabled: gstApplies,
      billDiscountPaise: billDiscount,
    });

    const series = SERIES_BY_TYPE[type] || "BILL";
    const customPrefix =
      type === "gst_invoice" || type === "simple_bill"
        ? shop.billSettings?.invoicePrefix || ""
        : "";
    const { number, invoiceNumber } = await getNextInvoiceNumber(
      req.auth.shopId,
      series,
      customPrefix
    );

    const paidPaise = Math.max(0, Math.min(calc.total, Math.trunc(Number(paid) || 0)));
    const balance = Math.max(0, calc.total - paidPaise);
    const status = deriveInvoiceStatus({
      total: calc.total,
      paid: paidPaise,
      dueDate,
      cancelledAt: null,
    });

    const invoiceDate = date ? new Date(date) : new Date();
    const resolvedMonth =
      billMonth && /^\d{4}-\d{2}$/.test(billMonth)
        ? billMonth
        : invoiceDate.toISOString().slice(0, 7);

    const invoice = await Invoice.create({
      shopId: req.auth.shopId,
      series,
      number,
      invoiceNumber,
      type,
      date: invoiceDate,
      billMonth: resolvedMonth,
      dueDate: dueDate ? new Date(dueDate) : null,
      customerId: resolvedCustId,
      customerSnapshot,
      items: calc.items,
      subtotal: calc.subtotal,
      discountTotal: calc.discountTotal,
      billDiscount: Math.trunc(Number(billDiscount) || 0),
      taxBreakdown: calc.taxBreakdown,
      taxMode,
      total: calc.total,
      paid: paidPaise,
      balance,
      status,
      isFinalized: false,
      customFields,
      notes,
      deletedAt: null,
    });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "create",
      entityType: "invoice",
      entityId: invoice._id,
      details: { invoiceNumber, type, total: calc.total },
    });

    res.status(201).json(invoice);
  } catch (err) {
    next(err);
  }
}

export async function updateInvoice(req, res, next) {
  try {
    const existing = await Invoice.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!existing) return res.status(404).json({ error: "Invoice not found" });

    if (existing.cancelledAt) {
      return res.status(400).json({ error: "Cancelled invoices cannot be edited" });
    }

    const shop = await Shop.findOne({ _id: req.auth.shopId, deletedAt: null });
    const {
      type = existing.type,
      date = existing.date,
      billMonth = existing.billMonth,
      dueDate = existing.dueDate,
      customerId = existing.customerId,
      customerSnapshot: rawSnap = existing.customerSnapshot,
      items = existing.items,
      taxMode = existing.taxMode || "auto",
      billDiscount = existing.billDiscount,
      customFields = existing.customFields,
      notes = existing.notes,
      paid,
    } = req.body;

    const { customerId: resolvedCustId, customerSnapshot } = await resolveCustomerSnapshot(
      req.auth.shopId,
      customerId,
      rawSnap
    );

    const gstApplies =
      type === "gst_invoice" || (type !== "simple_bill" && shop?.gstEnabled);

    const calc = computeInvoicePaise({
      items,
      shopState: shop?.state,
      customerState: customerSnapshot.state,
      shopStateCode: shop?.stateCode,
      customerStateCode: customerSnapshot.stateCode,
      taxMode,
      gstEnabled: gstApplies,
      billDiscountPaise: billDiscount,
    });

    const paidPaise =
      paid !== undefined
        ? Math.max(0, Math.min(calc.total, Math.trunc(Number(paid) || 0)))
        : existing.paid || 0;
    const balance = Math.max(0, calc.total - paidPaise);
    const status = deriveInvoiceStatus({
      total: calc.total,
      paid: paidPaise,
      dueDate,
      cancelledAt: null,
    });

    existing.type = type;
    existing.date = date ? new Date(date) : existing.date;
    existing.billMonth =
      billMonth && /^\d{4}-\d{2}$/.test(billMonth)
        ? billMonth
        : existing.date.toISOString().slice(0, 7);
    existing.dueDate = dueDate ? new Date(dueDate) : null;
    existing.customerId = resolvedCustId;
    existing.customerSnapshot = customerSnapshot;
    existing.items = calc.items;
    existing.subtotal = calc.subtotal;
    existing.discountTotal = calc.discountTotal;
    existing.billDiscount = Math.trunc(Number(billDiscount) || 0);
    existing.taxBreakdown = calc.taxBreakdown;
    existing.taxMode = taxMode;
    existing.total = calc.total;
    existing.paid = paidPaise;
    existing.balance = balance;
    existing.status = status;
    existing.isFinalized = false;
    existing.customFields = customFields;
    existing.notes = notes;
    await existing.save();

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "invoice",
      entityId: existing._id,
      details: { invoiceNumber: existing.invoiceNumber, total: calc.total },
    });

    res.json(existing);
  } catch (err) {
    next(err);
  }
}

export async function finalizeInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    if (invoice.cancelledAt) {
      return res.status(400).json({ error: "Cancelled invoice cannot be finalized" });
    }
    invoice.isFinalized = true;
    await invoice.save();

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "finalize",
      entityType: "invoice",
      entityId: invoice._id,
      details: { invoiceNumber: invoice.invoiceNumber },
    });

    res.json(invoice);
  } catch (err) {
    next(err);
  }
}

export async function cancelInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    if (invoice.cancelledAt) {
      return res.status(400).json({ error: "Invoice is already cancelled" });
    }

    invoice.cancelledAt = new Date();
    invoice.status = "cancelled";
    await invoice.save();

    let creditNote = null;
    if (invoice.isFinalized && invoice.type === "gst_invoice") {
      const { series, number, invoiceNumber } = await getNextInvoiceNumber(req.auth.shopId, "CN");
      creditNote = await Invoice.create({
        shopId: req.auth.shopId,
        series,
        number,
        invoiceNumber,
        type: "credit_note",
        date: new Date(),
        customerId: invoice.customerId,
        customerSnapshot: invoice.customerSnapshot,
        items: invoice.items,
        subtotal: invoice.subtotal,
        discountTotal: invoice.discountTotal,
        billDiscount: invoice.billDiscount,
        taxBreakdown: invoice.taxBreakdown,
        total: invoice.total,
        paid: invoice.total,
        balance: 0,
        status: "paid",
        isFinalized: true,
        creditNoteForId: invoice._id,
        notes: `Credit Note against cancelled ${invoice.invoiceNumber}`,
        deletedAt: null,
      });
    }

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "cancel",
      entityType: "invoice",
      entityId: invoice._id,
      details: {
        invoiceNumber: invoice.invoiceNumber,
        creditNoteId: creditNote?._id || null,
      },
    });

    res.json({ invoice, creditNote });
  } catch (err) {
    next(err);
  }
}

export async function recordInvoicePayment(req, res, next) {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });
    if (invoice.cancelledAt) {
      return res.status(400).json({ error: "Cannot update payment on a cancelled invoice" });
    }

    const total = Math.trunc(Number(invoice.total) || 0);
    const nextPaid =
      req.body?.paid !== undefined
        ? Math.max(0, Math.min(total, Math.trunc(Number(req.body.paid) || 0)))
        : total; // default: mark 100% paid

    invoice.paid = nextPaid;
    invoice.balance = Math.max(0, total - nextPaid);
    invoice.status = deriveInvoiceStatus({
      total,
      paid: nextPaid,
      dueDate: invoice.dueDate,
      cancelledAt: null,
    });
    await invoice.save();

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "payment",
      entityType: "invoice",
      entityId: invoice._id,
      details: { invoiceNumber: invoice.invoiceNumber, paid: nextPaid, balance: invoice.balance },
    });

    res.json(invoice);
  } catch (err) {
    next(err);
  }
}

export async function deleteInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, ...req.shopFilter });
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });

    invoice.deletedAt = new Date();
    await invoice.save();

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "delete",
      entityType: "invoice",
      entityId: invoice._id,
      details: { invoiceNumber: invoice.invoiceNumber },
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
