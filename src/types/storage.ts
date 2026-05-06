import type { GeneratedImage, ProviderName } from "./provider.js";

export interface UploadMetadata {
  jobId: string;
  provider: ProviderName;
  promptHash: string;
  requestedBy?: string;
}

export interface UploadedAsset {
  provider: ProviderName;
  secureUrl: string;
  publicId: string;
  bytes?: number;
  width?: number;
  height?: number;
}

export interface ImageStorage {
  upload(image: GeneratedImage, metadata: UploadMetadata): Promise<UploadedAsset>;
  delete(publicId: string): Promise<void>;
}
