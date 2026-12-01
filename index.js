import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { ensureSeedData } from "./seed.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 5001;

// Locally (when frontend dist/ exists one level up), serve it automatically for easy local demo.
// On standalone backend hosts (Render / Railway / Koyeb), only API routes + root health JSON are served.
const LOCAL_DIST = path.resolve(__dirname, "..", "dist");
const LOCAL_PUBLIC = path.resolve(__dirname, "..", "public");

if (fs.existsSync(LOCAL_PUBLIC)) {
  app.use(express.static(LOCAL_PUBLIC));
}

if (fs.existsSync(LOCAL_DIST)) {
  app.use(express.static(LOCAL_DIST));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(LOCAL_DIST, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res.json({
      ok: true,
      service: "Bill SaaS API",
      endpoints: ["/api/health", "/api/companies", "/api/seed"],
    });
  });
}

async function start() {
  await connectDB();
  await ensureSeedData({ forceReset: false });
  app.listen(PORT, () => {
    console.log(`Bill SaaS backend running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
