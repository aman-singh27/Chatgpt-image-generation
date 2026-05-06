export type ProviderName = "chatgpt" | "gemini" | "ideogram" | "flux" | string;

export interface GeneratedImage {
  provider: ProviderName;
  localPath: string;
  mimeType?: string;
  sourceUrl?: string;
  width?: number;
  height?: number;
  metadata?: Record<string, unknown>;
}

export interface ImageGenerationRequest {
  jobId: string;
  prompt: string;
  provider: ProviderName;
  requestedBy?: string;
  correlationId: string;
}

export interface ImageProvider {
  readonly name: ProviderName;
  generate(request: ImageGenerationRequest): Promise<GeneratedImage[]>;
  healthCheck?(): Promise<void>;
  shutdown?(): Promise<void>;
}
