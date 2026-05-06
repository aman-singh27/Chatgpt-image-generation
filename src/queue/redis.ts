import { Redis } from "ioredis";
import { config } from "../config/env.js";
import { logger } from "../logger/logger.js";

let connection: Redis | undefined;

export function getRedisConnection(): Redis {
  if (!connection) {
    connection = new Redis(config.redis.url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false
    });

    connection.on("connect", () => logger.info("redis connected"));
    connection.on("error", (error: Error) => logger.error({ err: error }, "redis error"));
  }

  return connection;
}

export async function closeRedisConnection(): Promise<void> {
  if (connection) {
    await connection.quit();
    connection = undefined;
  }
}
