import type { GeneratedImage, ImageGenerationRequest, ImageProvider } from "../../types/provider.js";
import { ProviderError } from "../../utils/errors.js";

export class GeminiProvider implements ImageProvider {
  readonly name = "gemini";

  generate(_request: ImageGenerationRequest): Promise<GeneratedImage[]> {
    throw new ProviderError("Gemini provider is scaffolded but not implemented yet", false);
  }
}
