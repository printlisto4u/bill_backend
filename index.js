import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOCAL_DIST_CANDIDATES = [
  path.resolve(__dirname, "..", "dist"),
  path.resolve(__dirname, "..", "bill", "dist"),
];
const LOCAL_DIST = LOCAL_DIST_CANDIDATES.find((p) => fs.existsSync(p));

if (LOCAL_DIST) {
  app.use(express.static(LOCAL_DIST));
  app.get(/^\/(?!api|uploads).*/, (_req, res) => {
    res.sendFile(path.join(LOCAL_DIST, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res.json({
      ok: true,
      service: "Bill SaaS Multi-Tenant API",
      endpoints: ["/api/health", "/api/auth", "/api/shop", "/api/customers", "/api/products", "/api/invoices"],
    });
  });
}

async function start() {
  await connectDB();
  app.listen(env.port, () => {
    console.log(`Bill SaaS backend running on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
