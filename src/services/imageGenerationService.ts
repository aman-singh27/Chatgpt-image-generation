import fs from "node:fs/promises";
import { logger, sanitizePromptForLog } from "../logger/logger.js";
import { getProviderRegistry } from "../providers/providerRegistry.js";
import { getImageStorage } from "../storage/index.js";
import type { ImageJobData, ImageJobResult } from "../types/jobs.js";
import { sha256 } from "../utils/files.js";

export class ImageGenerationService {
  async processJob(jobId: string, data: ImageJobData): Promise<ImageJobResult> {
    const provider = getProviderRegistry().get(data.provider);
    const storage = getImageStorage();

    logger.info(
      {
        jobId,
        requestId: data.requestId,
        provider: data.provider,
        source: data.source,
        prompt: sanitizePromptForLog(data.prompt)
      },
      "processing image job"
    );

    const generated = await provider.generate({
      jobId,
      prompt: data.prompt,
      provider: data.provider,
      requestedBy: data.userId ? String(data.userId) : data.source,
      correlationId: data.requestId
    });

    const uploaded = [];

    try {
      for (const image of generated) {
        uploaded.push(
          await storage.upload(image, {
            jobId,
            provider: data.provider,
            promptHash: sha256(data.prompt),
            requestedBy: data.userId ? String(data.userId) : data.source
          })
        );
      }
    } finally {
      await Promise.all(
        generated.map((image) => {
          if (uploaded.some((u) => u.secureUrl === "file:///" + image.localPath.replace(/\\/g, "/"))) {
            return Promise.resolve(); // Keep local file for debugging if not uploaded
          }
          return fs.unlink(image.localPath).catch((error) => {
            logger.warn({ err: error, path: image.localPath }, "temp image cleanup failed");
          });
        })
      );
    }

    logger.info({ jobId, count: uploaded.length }, "image job completed");
    return {
      requestId: data.requestId,
      provider: data.provider,
      images: uploaded
    };
  }
}
