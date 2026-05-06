import pino from "pino";
import { config } from "../config/env.js";

const redactPaths = [
  "telegram.token",
  "cloudinary.apiSecret",
  "cloudinary.apiKey",
  "req.headers.authorization",
  "req.headers.cookie"
];

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: redactPaths,
    censor: "[redacted]"
  },
  base: {
    service: "ai-image-orchestrator",
    env: config.nodeEnv
  }
});

export const sanitizePromptForLog = (prompt: string) => {
  const compact = prompt.replace(/\s+/g, " ").trim();
  return compact.length > 120 ? `${compact.slice(0, 117)}...` : compact;
};
