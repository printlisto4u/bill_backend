import Customer from "../models/Customer.js";
import { logAudit } from "../services/auditService.js";

export async function listCustomers(req, res, next) {
  try {
    const q = String(req.query.q || "").trim();
    const { page, limit, paginated } = req.query;
    const filter = { ...req.shopFilter };
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { phone: rx }];
    }

    if (paginated === "true" || page !== undefined) {
      const pageNum = Math.max(1, parseInt(page || "1", 10));
      const limitNum = Math.min(100, Math.max(5, parseInt(limit || "25", 10)));
      const skip = (pageNum - 1) * limitNum;
      const [items, total] = await Promise.all([
        Customer.find(filter).sort({ name: 1 }).skip(skip).limit(limitNum),
        Customer.countDocuments(filter),
      ]);
      return res.json({
        items,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      });
    }

    const customers = await Customer.find(filter).sort({ name: 1 });
    res.json(customers);
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteCustomers(req, res, next) {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length) return res.status(400).json({ error: "No customers selected" });
    const result = await Customer.updateMany(
      { _id: { $in: ids }, ...req.shopFilter },
      { $set: { deletedAt: new Date() } }
    );
    res.json({ ok: true, deletedCount: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req, res, next) {
  try {
    const customer = await Customer.create({
      ...req.body,
      shopId: req.auth.shopId,
      deletedAt: null,
    });
    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "create",
      entityType: "customer",
      entityId: customer._id,
      details: { name: customer.name },
    });
    res.status(201).json(customer);
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req, res, next) {
  try {
    const update = { ...req.body };
    delete update.shopId;
    delete update.deletedAt;

    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, ...req.shopFilter },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!customer) return res.status(404).json({ error: "Customer not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "update",
      entityType: "customer",
      entityId: customer._id,
    });
    res.json(customer);
  } catch (err) {
    next(err);
  }
}

export async function deleteCustomer(req, res, next) {
  try {
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, ...req.shopFilter },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
    if (!customer) return res.status(404).json({ error: "Customer not found" });

    await logAudit({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      action: "delete",
      entityType: "customer",
      entityId: customer._id,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
