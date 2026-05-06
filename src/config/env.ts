import "dotenv/config";
import path from "node:path";
import { z } from "zod";

const booleanFromString = z
  .union([z.boolean(), z.string()])
  .transform((value) => (typeof value === "boolean" ? value : value.toLowerCase() === "true"));

const numberFromString = (fallback: number) =>
  z
    .union([z.number(), z.string().regex(/^\d+$/)])
    .default(String(fallback))
    .transform((value) => Number(value));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.string().default("info"),
  APP_PORT: numberFromString(3000),
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  QUEUE_NAME: z.string().default("image-generation"),
  QUEUE_CONCURRENCY: numberFromString(1),
  QUEUE_ATTEMPTS: numberFromString(2),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_ALLOWED_USER_IDS: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_FOLDER_PREFIX: z.string().default("generated"),
  BROWSER_HEADLESS: booleanFromString.default(false),
  BROWSER_SLOW_MO_MS: numberFromString(0),
  BROWSER_PROFILE_ROOT: z.string().default("./profiles"),
  BROWSER_DEFAULT_TIMEOUT_MS: numberFromString(60_000),
  CHATGPT_PROFILE_NAME: z.string().default("chatgpt"),
  CHATGPT_BASE_URL: z.string().url().default("https://chatgpt.com"),
  CHATGPT_GENERATION_TIMEOUT_MS: numberFromString(420_000),
  CHATGPT_STABILIZATION_MS: numberFromString(5_000),
  DEFAULT_PROVIDER: z.string().default("chatgpt"),
  TEMP_DIR: z.string().default("./temp")
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
}

const env = parsed.data;
const cwd = process.cwd();

const resolvePath = (value: string) => (path.isAbsolute(value) ? value : path.resolve(cwd, value));

export const config = {
  nodeEnv: env.NODE_ENV,
  logLevel: env.LOG_LEVEL,
  app: {
    port: env.APP_PORT,
    baseUrl: env.APP_BASE_URL
  },
  redis: {
    url: env.REDIS_URL
  },
  queue: {
    name: env.QUEUE_NAME,
    concurrency: env.QUEUE_CONCURRENCY,
    attempts: env.QUEUE_ATTEMPTS
  },
  telegram: {
    token: env.TELEGRAM_BOT_TOKEN,
    allowedUserIds: env.TELEGRAM_ALLOWED_USER_IDS?.split(",")
      .map((id) => Number(id.trim()))
      .filter(Number.isFinite)
  },
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folderPrefix: env.CLOUDINARY_FOLDER_PREFIX
  },
  browser: {
    headless: env.BROWSER_HEADLESS,
    slowMoMs: env.BROWSER_SLOW_MO_MS,
    profileRoot: resolvePath(env.BROWSER_PROFILE_ROOT),
    defaultTimeoutMs: env.BROWSER_DEFAULT_TIMEOUT_MS
  },
  chatgpt: {
    profileName: env.CHATGPT_PROFILE_NAME,
    baseUrl: env.CHATGPT_BASE_URL,
    generationTimeoutMs: env.CHATGPT_GENERATION_TIMEOUT_MS,
    stabilizationMs: env.CHATGPT_STABILIZATION_MS
  },
  providers: {
    defaultProvider: env.DEFAULT_PROVIDER
  },
  tempDir: resolvePath(env.TEMP_DIR)
} as const;

export type AppConfig = typeof config;
