import Invoice from "../models/Invoice.js";
import Expense from "../models/Expense.js";
import { logAudit } from "../services/auditService.js";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function buildDateRange(yearParam, monthParam) {
  const hasYear = yearParam && yearParam !== "all" && /^\d{4}$/.test(String(yearParam));
  const hasMonth = monthParam && monthParam !== "all" && /^\d{1,2}$/.test(String(monthParam));

  if (hasYear && hasMonth) {
    const y = Number(yearParam);
    const m = Number(monthParam); // 1..12
    return {
      $gte: new Date(Date.UTC(y, m - 1, 1)),
      $lt: new Date(Date.UTC(y, m, 1)),
    };
  }
  if (hasYear) {
    const y = Number(yearParam);
    return {
      $gte: new Date(Date.UTC(y, 0, 1)),
      $lt: new Date(Date.UTC(y + 1, 0, 1)),
    };
  }
  return null;
}

export async function getDashboardSummary(req, res, next) {
  try {
    const shopId = req.auth.shopId;
    const { year = "all", month = "all" } = req.query;

    const allNonCancelled = await Invoice.find({
      shopId,
      deletedAt: null,
      status: { $ne: "cancelled" },
      type: { $ne: "credit_note" },
    })
      .select("invoiceNumber date customerSnapshot total subtotal paid balance status taxBreakdown type")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const allExpenses = await Expense.find({
      shopId,
      deletedAt: null,
    })
      .select("title category amount date note")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    // Collect available years (always include current year)
    const yearSet = new Set([new Date().getFullYear()]);
    for (const inv of allNonCancelled) {
      if (inv.date) yearSet.add(new Date(inv.date).getUTCFullYear());
    }
    for (const exp of allExpenses) {
      if (exp.date) yearSet.add(new Date(exp.date).getUTCFullYear());
    }
    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    const range = buildDateRange(year, month);
    const inRange = (d) => {
      if (!range) return true;
      const dt = new Date(d);
      return dt >= range.$gte && dt < range.$lt;
    };

    const filteredInvoices = allNonCancelled.filter((inv) => inRange(inv.date));
    const filteredExpenses = allExpenses.filter((exp) => inRange(exp.date));

    let totalSales = 0;
    let netIncome = 0;
    let totalTax = 0;
    let collected = 0;
    let pendingDues = 0;
    let paidCount = 0;
    let pendingCount = 0;

    for (const inv of filteredInvoices) {
      const tot = Math.trunc(Number(inv.total) || 0);
      const sub = Math.trunc(Number(inv.subtotal) || 0);
      const tax = Math.trunc(Number(inv.taxBreakdown?.totalTax) || 0);
      const paid = Math.trunc(Number(inv.paid) || 0);
      const bal = Math.max(0, Math.trunc(Number(inv.balance ?? tot - paid) || 0));

      totalSales += tot;
      netIncome += sub || Math.max(0, tot - tax);
      totalTax += tax;
      collected += paid;
      pendingDues += bal;
      if (bal === 0 && tot > 0) paidCount += 1;
      if (bal > 0) pendingCount += 1;
    }

    const totalExpenses = filteredExpenses.reduce(
      (sum, e) => sum + Math.trunc(Number(e.amount) || 0),
      0
    );
    const profit = netIncome - totalExpenses;

    // 12-month trend for the selected year (or latest available year if year="all")
    const chartYear =
      year && year !== "all" && /^\d{4}$/.test(String(year))
        ? Number(year)
        : availableYears[0] || new Date().getFullYear();

    const monthlyTrend = MONTH_LABELS.map((label, idx) => ({
      month: idx + 1,
      label,
      sales: 0,
      collected: 0,
      pending: 0,
      expenses: 0,
      profit: 0,
      count: 0,
    }));

    for (const inv of allNonCancelled) {
      const dt = new Date(inv.date);
      if (dt.getUTCFullYear() !== chartYear) continue;
      const mIdx = dt.getUTCMonth();
      const bucket = monthlyTrend[mIdx];
      const tot = Math.trunc(Number(inv.total) || 0);
      const sub = Math.trunc(Number(inv.subtotal) || 0);
      const tax = Math.trunc(Number(inv.taxBreakdown?.totalTax) || 0);
      const paid = Math.trunc(Number(inv.paid) || 0);
      const bal = Math.max(0, Math.trunc(Number(inv.balance ?? tot - paid) || 0));

      bucket.sales += tot;
      bucket.collected += paid;
      bucket.pending += bal;
      bucket.profit += sub || Math.max(0, tot - tax);
      bucket.count += 1;
    }

    for (const exp of allExpenses) {
      const dt = new Date(exp.date);
      if (dt.getUTCFullYear() !== chartYear) continue;
      const mIdx = dt.getUTCMonth();
      const amt = Math.trunc(Number(exp.amount) || 0);
      monthlyTrend[mIdx].expenses += amt;
      monthlyTrend[mIdx].profit -= amt;
    }

    const pendingBills = filteredInvoices
      .filter((inv) => Math.trunc(Number(inv.balance) || 0) > 0)
      .sort((a, b) => (b.balance || 0) - (a.balance || 0))
      .slice(0, 6)
      .map((inv) => ({
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        date: inv.date,
        customerName: inv.customerSnapshot?.name || "Walk-in Customer",
        customerPhone: inv.customerSnapshot?.phone || "",
        total: inv.total,
        paid: inv.paid,
        balance: inv.balance,
        status: inv.status,
      }));

    res.json({
      period: { year: String(year), month: String(month), chartYear },
      availableYears,
      kpis: {
        totalSales,
        netIncome,
        totalTax,
        collected,
        pendingDues,
        totalExpenses,
        profit,
        billCount: filteredInvoices.length,
        paidCount,
        pendingCount,
      },
      monthlyTrend,
      pendingBills,
      expenses: filteredExpenses.slice(0, 12),
    });
  } catch (err) {
    next(err);
  }
}

export async function createExpense(req, res, next) {
  try {
    const title = String(req.body?.title || "").trim();
    const amount = Math.trunc(Number(req.body?.amount) || 0);
    if (!title) return res.status(400).json({ error: "Expense title is required" });
    if (amount <= 0) return res.status(400).json({ error: "Amount must be greater than 0" });

    const validCats = ["Material", "Rent", "Staff", "Electricity", "Transport", "Other"];
    const category = validCats.includes(req.body?.category) ? req.body.category : "Other";
    const date = req.body?.date ? new Date(req.body.date) : new Date();

    const expense = await Expense.create({
      shopId: req.auth.shopId,
      title,
      category,
      amount,
      date,
      note: String(req.body?.note || "").trim().slice(0, 300),
      deletedAt: null,
    });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "create",
      entityType: "expense",
      entityId: expense._id,
      details: { title, category, amount },
    });

    res.status(201).json(expense);
  } catch (err) {
    next(err);
  }
}

export async function deleteExpense(req, res, next) {
  try {
    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, ...req.shopFilter },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
    if (!expense) return res.status(404).json({ error: "Expense not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
