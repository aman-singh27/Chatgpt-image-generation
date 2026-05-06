import { Queue, QueueEvents, type JobsOptions } from "bullmq";
import { v4 as uuid } from "uuid";
import { config } from "../config/env.js";
import { logger, sanitizePromptForLog } from "../logger/logger.js";
import type { ImageJobData, ImageJobResult } from "../types/jobs.js";
import type { ProviderName } from "../types/provider.js";
import { getRedisConnection } from "./redis.js";

export const IMAGE_JOB_NAME = "generate-image";

let queue: Queue<ImageJobData, ImageJobResult> | undefined;
let queueEvents: QueueEvents | undefined;

export function getImageQueue(): Queue<ImageJobData, ImageJobResult> {
  if (!queue) {
    queue = new Queue<ImageJobData, ImageJobResult>(config.queue.name, {
      connection: getRedisConnection(),
      defaultJobOptions: defaultJobOptions()
    });
  }
  return queue;
}

export function getImageQueueEvents(): QueueEvents {
  if (!queueEvents) {
    queueEvents = new QueueEvents(config.queue.name, {
      connection: getRedisConnection()
    });
  }
  return queueEvents;
}

export async function enqueueImageJob(input: {
  prompt: string;
  provider?: ProviderName | undefined;
  source: ImageJobData["source"];
  chatId?: number | undefined;
  userId?: number | undefined;
}): Promise<{ id: string; requestId: string }> {
  const requestId = uuid();
  const provider = input.provider ?? config.providers.defaultProvider;
  const data: ImageJobData = {
    prompt: input.prompt,
    provider,
    source: input.source,
    requestId
  };
  if (input.chatId !== undefined) {
    data.chatId = input.chatId;
  }
  if (input.userId !== undefined) {
    data.userId = input.userId;
  }

  const job = await getImageQueue().add(IMAGE_JOB_NAME, data);
  logger.info(
    {
      jobId: job.id,
      requestId,
      provider,
      source: input.source,
      prompt: sanitizePromptForLog(input.prompt)
    },
    "image job queued"
  );

  return { id: String(job.id), requestId };
}

export async function closeImageQueue(): Promise<void> {
  await Promise.all([queue?.close(), queueEvents?.close()]);
  queue = undefined;
  queueEvents = undefined;
}

function defaultJobOptions(): JobsOptions {
  return {
    attempts: config.queue.attempts,
    backoff: {
      type: "exponential",
      delay: 15_000
    },
    removeOnComplete: {
      age: 86_400,
      count: 500
    },
    removeOnFail: {
      age: 604_800,
      count: 1000
    }
  };
}
