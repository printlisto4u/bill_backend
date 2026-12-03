export function errorHandler(err, _req, res, _next) {
  console.error("API Error:", err);

  if (err?.name === "CastError") {
    return res.status(400).json({ error: "Invalid ID format" });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: "Duplicate record already exists" });
  }
  if (err?.name === "ValidationError") {
    return res.status(400).json({ error: err.message });
  }

  const status = err.status || 500;
  res.status(status).json({
    error: err.message || "Internal server error",
  });
}
