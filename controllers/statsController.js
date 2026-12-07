import Invoice from "../models/Invoice.js";

/**
 * MongoDB aggregation stats endpoint scoped by req.shopFilter (shopId + deletedAt: null).
 * Returns KPIs, pending dues, income, profit (from taxable - costPrice*qty),
 * month-wise breakdown, year-wise breakdown, most-billed products, and top pending customers.
 */
export async function getDashboardStats(req, res, next) {
  try {
    const now = new Date();
    const defaultMonth = now.toISOString().slice(0, 7);
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : defaultMonth;
    const year = /^\d{4}$/.test(req.query.year || "") ? req.query.year : month.slice(0, 4);

    const baseMatch = {
      ...req.shopFilter,
      status: { $ne: "cancelled" },
      type: { $ne: "credit_note" },
    };

    // Helper stage to normalize effectiveMonth ("YYYY-MM") and item cost
    const addEffectiveFields = {
      $addFields: {
        effectiveMonth: {
          $ifNull: [
            "$billMonth",
            { $dateToString: { format: "%Y-%m", date: "$date" } },
          ],
        },
        billCost: {
          $sum: {
            $map: {
              input: { $ifNull: ["$items", []] },
              as: "it",
              in: {
                $multiply: [
                  { $ifNull: ["$$it.costPrice", 0] },
                  { $ifNull: ["$$it.qty", 1] },
                ],
              },
            },
          },
        },
      },
    };

    const addProfitField = {
      $addFields: {
        effectiveYear: { $substrBytes: ["$effectiveMonth", 0, 4] },
        estimatedProfit: { $subtract: ["$subtotal", "$billCost"] },
      },
    };

    const [
      overallArr,
      monthKpiArr,
      monthWise,
      yearWise,
      topProducts,
      pendingCustomers,
    ] = await Promise.all([
      // 1. Overall all-time KPIs
      Invoice.aggregate([
        { $match: baseMatch },
        addEffectiveFields,
        addProfitField,
        {
          $group: {
            _id: null,
            totalBilled: { $sum: "$total" },
            totalIncome: { $sum: "$paid" },
            totalPendingDues: { $sum: "$balance" },
            totalProfit: { $sum: "$estimatedProfit" },
            billCount: { $sum: 1 },
            paidCount: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } },
            pendingCount: { $sum: { $cond: [{ $ne: ["$status", "paid"] }, 1, 0] } },
          },
        },
      ]),

      // 2. Selected Month KPIs
      Invoice.aggregate([
        { $match: baseMatch },
        addEffectiveFields,
        addProfitField,
        { $match: { effectiveMonth: month } },
        {
          $group: {
            _id: null,
            totalBilled: { $sum: "$total" },
            totalIncome: { $sum: "$paid" },
            totalPendingDues: { $sum: "$balance" },
            totalProfit: { $sum: "$estimatedProfit" },
            billCount: { $sum: 1 },
          },
        },
      ]),

      // 3. Month-wise breakdown for selected year
      Invoice.aggregate([
        { $match: baseMatch },
        addEffectiveFields,
        addProfitField,
        { $match: { effectiveYear: year } },
        {
          $group: {
            _id: "$effectiveMonth",
            billed: { $sum: "$total" },
            income: { $sum: "$paid" },
            pending: { $sum: "$balance" },
            profit: { $sum: "$estimatedProfit" },
            billCount: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // 4. Year-wise breakdown
      Invoice.aggregate([
        { $match: baseMatch },
        addEffectiveFields,
        addProfitField,
        {
          $group: {
            _id: "$effectiveYear",
            billed: { $sum: "$total" },
            income: { $sum: "$paid" },
            pending: { $sum: "$balance" },
            profit: { $sum: "$estimatedProfit" },
            billCount: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
      ]),

      // 5. Most billed products
      Invoice.aggregate([
        { $match: baseMatch },
        { $unwind: "$items" },
        {
          $group: {
            _id: { $toLower: { $trim: { input: "$items.name" } } },
            name: { $first: "$items.name" },
            unit: { $first: "$items.unit" },
            totalQty: { $sum: "$items.qty" },
            totalRevenue: { $sum: "$items.total" },
            totalProfit: {
              $sum: {
                $subtract: [
                  "$items.taxable",
                  { $multiply: [{ $ifNull: ["$items.costPrice", 0] }, { $ifNull: ["$items.qty", 1] }] },
                ],
              },
            },
            billCount: { $sum: 1 },
          },
        },
        { $sort: { totalRevenue: -1, totalQty: -1 } },
        { $limit: 15 },
      ]),

      // 6. Pending dues by customer ("Who owes me most")
      Invoice.aggregate([
        { $match: { ...baseMatch, balance: { $gt: 0 } } },
        {
          $group: {
            _id: {
              $ifNull: ["$customerId", "$customerSnapshot.name"],
            },
            customerName: { $first: "$customerSnapshot.name" },
            phone: { $first: "$customerSnapshot.phone" },
            pendingAmount: { $sum: "$balance" },
            billCount: { $sum: 1 },
          },
        },
        { $sort: { pendingAmount: -1 } },
        { $limit: 15 },
      ]),
    ]);

    const emptyKpi = {
      totalBilled: 0,
      totalIncome: 0,
      totalPendingDues: 0,
      totalProfit: 0,
      billCount: 0,
      paidCount: 0,
      pendingCount: 0,
    };

    res.json({
      month,
      year,
      overall: overallArr[0] || emptyKpi,
      selectedMonth: monthKpiArr[0] || emptyKpi,
      monthWise: monthWise.map((m) => ({ month: m._id, ...m })),
      yearWise: yearWise.map((y) => ({ year: y._id, ...y })),
      topProducts,
      pendingCustomers,
    });
  } catch (err) {
    next(err);
  }
}
