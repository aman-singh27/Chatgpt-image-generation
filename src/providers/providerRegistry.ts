import type { ImageProvider, ProviderName } from "../types/provider.js";
import { ValidationError } from "../utils/errors.js";
import { ChatGPTProvider } from "./chatgpt/ChatGPTProvider.js";
import { FluxProvider } from "./placeholders/FluxProvider.js";
import { GeminiProvider } from "./placeholders/GeminiProvider.js";
import { IdeogramProvider } from "./placeholders/IdeogramProvider.js";

class ProviderRegistry {
  private readonly providers = new Map<ProviderName, ImageProvider>();

  register(provider: ImageProvider): void {
    this.providers.set(provider.name, provider);
  }

  get(name: ProviderName): ImageProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new ValidationError(`Unknown provider "${name}"`);
    }
    return provider;
  }

  list(): ProviderName[] {
    return Array.from(this.providers.keys());
  }

  async shutdown(): Promise<void> {
    await Promise.all(Array.from(this.providers.values()).map((provider) => provider.shutdown?.()));
  }
}

let registry: ProviderRegistry | undefined;

export function getProviderRegistry(): ProviderRegistry {
  if (!registry) {
    registry = new ProviderRegistry();
    registry.register(new ChatGPTProvider());
    registry.register(new GeminiProvider());
    registry.register(new IdeogramProvider());
    registry.register(new FluxProvider());
  }

  return registry;
}
