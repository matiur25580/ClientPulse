import "dotenv/config";
import { z } from "zod";
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/clientpulse"),
  JWT_SECRET: z.string().min(32).default("development-only-change-this-secret-32"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info")
});
const parsed = schema.safeParse(process.env);
if (!parsed.success) throw new Error("Invalid environment configuration: " + parsed.error.issues.map(i => i.path.join(".")).join(", "));
if (parsed.data.NODE_ENV === "production" && parsed.data.JWT_SECRET.startsWith("development-only")) throw new Error("JWT_SECRET must be configured in production");
export const env = parsed.data;
