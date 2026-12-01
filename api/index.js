import app from "../app.js";

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: "Bill SaaS API",
    endpoints: ["/api/health", "/api/companies", "/api/seed"],
  });
});

export default app;
