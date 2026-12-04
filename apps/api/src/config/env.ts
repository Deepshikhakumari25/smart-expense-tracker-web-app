import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16).default("development-only-secret-change-me"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  EXCHANGE_RATE_PROVIDER: z.string().default("demo"),
  EXCHANGE_RATE_API_URL: z.string().default("https://api.frankfurter.app")
});

export const env = envSchema.parse(process.env);
export const allowedOrigins = env.CORS_ORIGINS.split(",").map((value) => value.trim());
