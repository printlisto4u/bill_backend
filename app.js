import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import apiRoutes from "./routes/api.js";
import { ensureSeedData } from "./seed.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

let seededOnce = false;

// Ensure MongoDB connection + initial seed on cold starts (both local & Vercel serverless)
app.use("/api", async (_req, _res, next) => {
  try {
    await connectDB();
    if (!seededOnce) {
      await ensureSeedData({ forceReset: false });
      seededOnce = true;
    }
    next();
  } catch (err) {
    next(err);
  }
});

app.use("/api", apiRoutes);

app.use((err, _req, res, _next) => {
  console.error("API Error:", err);
  res.status(err.status || 500).json({
    error: err.message || "Internal server error",
  });
});

export default app;
