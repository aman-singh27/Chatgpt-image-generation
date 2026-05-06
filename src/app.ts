import { logger } from "./logger/logger.js";
import { ensureRuntimeDirs } from "./utils/files.js";

await ensureRuntimeDirs();

await Promise.all([import("./api/server.js"), import("./bot/telegramBot.js")]);

logger.info("application entrypoint started");
