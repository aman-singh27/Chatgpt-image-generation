import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { config } from "../config/env.js";
import { logger } from "../logger/logger.js";
import type { ImageStorage, UploadedAsset, UploadMetadata } from "../types/storage.js";
import type { GeneratedImage } from "../types/provider.js";
import { StorageError } from "../utils/errors.js";
import { dateFolder } from "../utils/files.js";
import { withRetry } from "../utils/retry.js";

export class CloudinaryStorage implements ImageStorage {
  private configured: boolean;

  constructor() {
    this.configured = !!(
      config.cloudinary.cloudName &&
      config.cloudinary.apiKey &&
      config.cloudinary.apiSecret
    );

    if (this.configured) {
      cloudinary.config({
        cloud_name: config.cloudinary.cloudName,
        api_key: config.cloudinary.apiKey,
        api_secret: config.cloudinary.apiSecret,
        secure: true
      });
    } else {
      logger.warn("Cloudinary not configured. Skipping uploads and returning local file paths.");
    }
  }

  async upload(image: GeneratedImage, metadata: UploadMetadata): Promise<UploadedAsset> {
    if (!this.configured) {
      return {
        provider: image.provider,
        secureUrl: "file:///" + image.localPath.replace(/\\/g, "/"),
        publicId: "local-" + Date.now(),
        bytes: 0,
        width: 0,
        height: 0
      };
    }

    const folder = dateFolder(config.cloudinary.folderPrefix);
    logger.info({ provider: image.provider, folder, jobId: metadata.jobId }, "uploading image");

    const result = await withRetry(
      () =>
        cloudinary.uploader.upload(image.localPath, {
          folder,
          resource_type: "image",
          context: {
            provider: metadata.provider,
            job_id: metadata.jobId,
            prompt_hash: metadata.promptHash,
            requested_by: metadata.requestedBy ?? ""
          },
          tags: ["ai-image-orchestrator", metadata.provider]
        }),
      { attempts: 3, baseDelayMs: 2_000, label: "cloudinary.upload" }
    ).catch((error) => {
      throw new StorageError("Cloudinary upload failed", true, error);
    });

    return this.mapUploadResult(image, result);
  }

  async delete(publicId: string): Promise<void> {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" }).catch((error) => {
      throw new StorageError(`Cloudinary deletion failed for ${publicId}`, true, error);
    });
  }

  private mapUploadResult(image: GeneratedImage, result: UploadApiResponse): UploadedAsset {
    return {
      provider: image.provider,
      secureUrl: result.secure_url,
      publicId: result.public_id,
      bytes: result.bytes,
      width: result.width,
      height: result.height
    };
  }
}
