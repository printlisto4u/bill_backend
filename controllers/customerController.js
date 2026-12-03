import Customer from "../models/Customer.js";
import { logAudit } from "../services/auditService.js";

export async function listCustomers(req, res, next) {
  try {
    const q = String(req.query.q || "").trim();
    const filter = { ...req.shopFilter };
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { phone: rx }];
    }
    const customers = await Customer.find(filter).sort({ name: 1 });
    res.json(customers);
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
