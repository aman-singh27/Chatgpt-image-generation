import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "../config/env.js";

export async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

export async function ensureRuntimeDirs(): Promise<void> {
  await Promise.all([ensureDir(config.tempDir), ensureDir(config.browser.profileRoot)]);
}

export function createTempImagePath(extension = "png"): string {
  return path.join(config.tempDir, `${crypto.randomUUID()}.${extension.replace(/^\./, "")}`);
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function dateFolder(prefix: string, date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${prefix}/${yyyy}/${mm}/${dd}`;
}
