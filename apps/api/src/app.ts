import "express-async-errors";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { z } from "zod";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { databaseReady } from "./config/database.js";
import { customerSuccessRouter } from "./customer-success.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on("finish", () => logger.info({ method: req.method, path: req.path, statusCode: res.statusCode, durationMs: Number(process.hrtime.bigint() - start) / 1e6 }, "HTTP request completed"));
    next();
  });
  app.get("/api/health/live", (_q, s) => s.status(200).json({ status: "ok", service: "clientpulse-api" }));
  app.get("/api/health/ready", (_q, s) => {
    const ready = databaseReady();
    return s.status(ready ? 200 : 503).json({ status: ready ? "ready" : "not_ready", database: ready ? "connected" : "disconnected" });
  });
  app.use("/api", customerSuccessRouter);
  app.use((_q, s) => s.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } }));
  const errors: ErrorRequestHandler = (e, _q, s, _n) => {
    if (e instanceof z.ZodError) return s.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Request validation failed" } });
    if (e instanceof Error && e.name === "CastError") return s.status(400).json({ error: { code: "INVALID_IDENTIFIER", message: "A valid resource identifier is required" } });
    logger.error({ err: e }, "Unhandled request error");
    return s.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } });
  };
  app.use(errors);
  return app;
}
