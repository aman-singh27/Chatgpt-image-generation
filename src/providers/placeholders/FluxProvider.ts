import type { GeneratedImage, ImageGenerationRequest, ImageProvider } from "../../types/provider.js";
import { ProviderError } from "../../utils/errors.js";

export class FluxProvider implements ImageProvider {
  readonly name = "flux";

  generate(_request: ImageGenerationRequest): Promise<GeneratedImage[]> {
    throw new ProviderError("Flux provider is scaffolded but not implemented yet", false);
  }
}
