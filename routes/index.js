import express from "express";
import mongoose from "mongoose";
import authRoutes from "./authRoutes.js";
import shopRoutes from "./shopRoutes.js";
import customerRoutes from "./customerRoutes.js";
import productRoutes from "./productRoutes.js";
import invoiceRoutes from "./invoiceRoutes.js";
import templateRoutes from "./templateRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import statsRoutes from "./statsRoutes.js";

const router = express.Router();

router.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "bill-saas-api",
    dbState: mongoose.connection.readyState,
    dbName: mongoose.connection.name,
  });
});

router.use("/auth", authRoutes);
router.use("/shop", shopRoutes);
router.use("/customers", customerRoutes);
router.use("/products", productRoutes);
router.use("/invoices", invoiceRoutes);
router.use("/templates", templateRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/stats", statsRoutes);

export default router;
