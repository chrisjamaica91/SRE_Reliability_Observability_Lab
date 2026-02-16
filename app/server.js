const express = require("express");
const client = require("prom-client");

const app = express();
const port = process.env.PORT || 3000;

// --- Prometheus metrics ---
client.collectDefaultMetrics();

const httpRequestsTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "route", "status"],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Request duration in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});

// --- readiness flag (simulates dependency issues) ---
let isReady = true;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// middleware to record metrics
app.use((req, res, next) => {
  const route = req.path;
  const method = req.method;

  const end = httpRequestDurationSeconds.startTimer({ method, route });

  res.on("finish", () => {
    const status = String(res.statusCode);
    httpRequestsTotal.inc({ method, route, status });
    end({ status });
  });

  next();
});

// --- v2 "regression": add baseline latency to every request ---
const BASE_LATENCY_MS = Number(process.env.BASE_LATENCY_MS || 0);

app.use(async (req, res, next) => {
  if (BASE_LATENCY_MS > 0) {
    await sleep(BASE_LATENCY_MS);
  }
  next();
});

// basic endpoint
app.get("/", (req, res) => {
  res.json({
    ok: true,
    service: "sre-lab-api",
    version: process.env.APP_VERSION || "v1",
  });
});

// liveness probe endpoint
app.get("/healthz", (req, res) => {
  res.status(200).send("ok");
});

// readiness probe endpoint
app.get("/readyz", (req, res) => {
  if (!isReady) return res.status(503).send("not ready");
  res.status(200).send("ready");
});

// simulate latency: /work?ms=800
app.get("/work", async (req, res) => {
  const ms = Number(req.query.ms || 200);
  await sleep(ms);
  res.json({ didWork: true, ms });
});

// simulate errors: /error?rate=0.3
app.get("/error", (req, res) => {
  const rate = Number(req.query.rate || 0.2);
  if (Math.random() < rate) {
    return res.status(500).json({ ok: false, message: "simulated error" });
  }
  res.json({ ok: true, message: "no error this time" });
});

// toggle readiness (simulate dependency down)
app.post("/ready/disable", (req, res) => {
  isReady = false;
  res.json({ isReady });
});
app.post("/ready/enable", (req, res) => {
  isReady = true;
  res.json({ isReady });
});

// prometheus metrics endpoint
app.get("/metrics", async (req, res) => {
  res.set("Content-Type", client.register.contentType);
  res.end(await client.register.metrics());
});

app.listen(port, () => {
  console.log(`sre-lab-api listening on port ${port}`);
});
