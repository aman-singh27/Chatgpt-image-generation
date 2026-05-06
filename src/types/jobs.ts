import type { ProviderName } from "./provider.js";

export type ImageJobSource = "telegram" | "api" | "terminal" | "webhook";

export interface ImageJobData {
  prompt: string;
  provider: ProviderName;
  source: ImageJobSource;
  chatId?: number | undefined;
  userId?: number | undefined;
  requestId: string;
}

export interface StoredImage {
  provider: ProviderName;
  secureUrl: string;
  publicId: string;
  bytes?: number;
  width?: number;
  height?: number;
}

export interface ImageJobResult {
  requestId: string;
  provider: ProviderName;
  images: StoredImage[];
}

export type ImageJobStatus = "queued" | "active" | "completed" | "failed" | "delayed" | "waiting";
