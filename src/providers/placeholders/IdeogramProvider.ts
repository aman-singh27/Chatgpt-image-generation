import type { GeneratedImage, ImageGenerationRequest, ImageProvider } from "../../types/provider.js";
import { ProviderError } from "../../utils/errors.js";

export class IdeogramProvider implements ImageProvider {
  readonly name = "ideogram";

  generate(_request: ImageGenerationRequest): Promise<GeneratedImage[]> {
    throw new ProviderError("Ideogram provider is scaffolded but not implemented yet", false);
  }
}
