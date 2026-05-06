import TelegramBot from "node-telegram-bot-api";
import { config } from "../config/env.js";
import { logger, sanitizePromptForLog } from "../logger/logger.js";
import {
  closeImageQueue,
  enqueueImageJob,
  getImageQueue,
  getImageQueueEvents
} from "../queue/imageQueue.js";
import { closeRedisConnection } from "../queue/redis.js";
import type { ImageJobResult } from "../types/jobs.js";
import { ValidationError } from "../utils/errors.js";
import { installShutdownHooks, registerShutdownHandler } from "../utils/shutdown.js";

if (!config.telegram.token) {
  throw new ValidationError("TELEGRAM_BOT_TOKEN is required to start the Telegram bot");
}

const bot = new TelegramBot(config.telegram.token, { polling: true });
const queueEvents = getImageQueueEvents();
const allowedUsers = config.telegram.allowedUserIds;

function isAllowed(userId?: number): boolean {
  return !allowedUsers?.length || (userId !== undefined && allowedUsers.includes(userId));
}

bot.onText(/^\/start$/, async (msg) => {
  if (!isAllowed(msg.from?.id)) return;
  await safeSend(
    msg.chat.id,
    "AI Image Orchestrator is running.\nUse /generate <prompt> to create an image."
  );
});

bot.onText(/^\/help$/, async (msg) => {
  if (!isAllowed(msg.from?.id)) return;
  await safeSend(
    msg.chat.id,
    [
      "Commands:",
      "/generate <prompt> - queue an image generation job",
      "/status <jobId> - check job status",
      "/help - show this help"
    ].join("\n")
  );
});

bot.onText(/^\/generate(?:\s+([\s\S]+))?$/, async (msg, match) => {
  if (!isAllowed(msg.from?.id)) return;

  const prompt = match?.[1]?.trim();
  if (!prompt) {
    await safeSend(msg.chat.id, "Usage: /generate cinematic dark japandi interior");
    return;
  }

  try {
    const enqueueInput: Parameters<typeof enqueueImageJob>[0] = {
      prompt,
      source: "telegram",
      chatId: msg.chat.id
    };
    if (msg.from?.id !== undefined) {
      enqueueInput.userId = msg.from.id;
    }

    const job = await enqueueImageJob(enqueueInput);

    await safeSend(msg.chat.id, `Generating...\nJob ID: ${job.id}`);
    logger.info(
      {
        jobId: job.id,
        chatId: msg.chat.id,
        userId: msg.from?.id,
        prompt: sanitizePromptForLog(prompt)
      },
      "telegram generation queued"
    );
  } catch (error) {
    logger.error({ err: error }, "telegram enqueue failed");
    await safeSend(msg.chat.id, "Failed to queue generation. Check service logs.");
  }
});

bot.onText(/^\/status(?:\s+(\S+))?$/, async (msg, match) => {
  if (!isAllowed(msg.from?.id)) return;

  const jobId = match?.[1]?.trim();
  if (!jobId) {
    await safeSend(msg.chat.id, "Usage: /status <jobId>");
    return;
  }

  const job = await getImageQueue().getJob(jobId);
  if (!job) {
    await safeSend(msg.chat.id, `No job found for ${jobId}`);
    return;
  }

  const state = await job.getState();
  await safeSend(msg.chat.id, `Job ${jobId}: ${state}`);
});

bot.on("message", async (msg) => {
  if (!isAllowed(msg.from?.id)) return;
  if (msg.text?.startsWith("/")) return;

  await safeSend(msg.chat.id, "Use /generate <prompt> to create an image.");
});

queueEvents.on("completed", async ({ jobId, returnvalue }) => {
  const job = await getImageQueue().getJob(jobId);
  const chatId = job?.data.chatId;
  if (!chatId) return;

  const result =
    typeof returnvalue === "string"
      ? (JSON.parse(returnvalue) as ImageJobResult)
      : (returnvalue as unknown as ImageJobResult);

  for (const image of result.images) {
    try {
      let photoSource = image.secureUrl;
      if (photoSource.startsWith("file:///")) {
        photoSource = decodeURI(photoSource.replace("file:///", ""));
      }
      
      await bot.sendPhoto(chatId, photoSource, {
        caption: `Provider: ${image.provider}`
      });
    } catch (error) {
      logger.error({ err: error, url: image.secureUrl }, "telegram sendPhoto failed");
      await safeSend(chatId, `Generated Image (${image.provider}):\n${image.secureUrl}`);
    }
  }
});

queueEvents.on("failed", async ({ jobId, failedReason }) => {
  const job = await getImageQueue().getJob(jobId);
  const chatId = job?.data.chatId;
  if (!chatId) return;

  await safeSend(chatId, `Generation failed for job ${jobId}.\n${failedReason}`);
});

async function safeSend(chatId: number, text: string): Promise<void> {
  await bot.sendMessage(chatId, text, { disable_web_page_preview: false }).catch((error) => {
    logger.error({ err: error, chatId }, "telegram send failed");
  });
}

registerShutdownHandler(async () => {
  await bot.stopPolling();
  await closeImageQueue();
  await closeRedisConnection();
});

installShutdownHooks();
logger.info("telegram bot started");
