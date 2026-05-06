import { Worker } from "bullmq";
import { config } from "../config/env.js";
import { logger } from "../logger/logger.js";
import { getProviderRegistry } from "../providers/providerRegistry.js";
import { getRedisConnection, closeRedisConnection } from "../queue/redis.js";
import { IMAGE_JOB_NAME } from "../queue/imageQueue.js";
import { ImageGenerationService } from "../services/imageGenerationService.js";
import type { ImageJobData, ImageJobResult } from "../types/jobs.js";
import { ensureRuntimeDirs } from "../utils/files.js";
import { installShutdownHooks, registerShutdownHandler } from "../utils/shutdown.js";

const service = new ImageGenerationService();

await ensureRuntimeDirs();

const worker = new Worker<ImageJobData, ImageJobResult>(
  config.queue.name,
  async (job) => {
    if (job.name !== IMAGE_JOB_NAME) {
      throw new Error(`Unsupported job name: ${job.name}`);
    }
    return service.processJob(String(job.id), job.data);
  },
  {
    connection: getRedisConnection(),
    concurrency: config.queue.concurrency,
    lockDuration: 240000
  }
);

worker.on("active", (job) => logger.info({ jobId: job.id }, "worker job active"));
worker.on("completed", (job, result) =>
  logger.info({ jobId: job.id, imageCount: result.images.length }, "worker job completed")
);
worker.on("failed", (job, error) =>
  logger.error({ jobId: job?.id, err: error }, "worker job failed")
);
worker.on("error", (error) => logger.error({ err: error }, "worker error"));

registerShutdownHandler(async () => {
  await worker.close();
  await getProviderRegistry().shutdown();
  await closeRedisConnection();
});

installShutdownHooks();
logger.info(
  { queue: config.queue.name, concurrency: config.queue.concurrency },
  "image worker started"
);
