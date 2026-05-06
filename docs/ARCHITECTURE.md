# AI Image Orchestrator Architecture

## Layered Flow

```text
Input Layer
  Telegram bot, REST API, terminal script
      ↓
Job Queue
  BullMQ + Redis
      ↓
Generation Engine
  ImageGenerationService
      ↓
Provider Layer
  ImageProvider interface: ChatGPT now, Gemini/Ideogram/Flux scaffolded
      ↓
Storage Layer
  Cloudinary adapter
      ↓
Response Layer
  Telegram completion listener, API job status endpoint
```

The architecture intentionally keeps Telegram, Playwright, ChatGPT, BullMQ, and Cloudinary separate. Inputs enqueue jobs. Workers process jobs. Providers generate local image files. Storage uploads those files and returns CDN URLs. Response adapters decide how to notify the caller.

## Runtime Components

- `src/api/server.ts` exposes health, generation, and job status endpoints.
- `src/bot/telegramBot.ts` handles `/start`, `/generate`, `/status`, and `/help`.
- `src/queue/imageQueue.ts` owns BullMQ queue creation and enqueue behavior.
- `src/workers/image.worker.ts` processes queued jobs with controlled concurrency.
- `src/services/imageGenerationService.ts` coordinates provider generation, Cloudinary upload, and temp cleanup.
- `src/providers/providerRegistry.ts` resolves provider implementations by name.
- `src/browser/browserManager.ts` owns persistent Chromium contexts.
- `src/storage/cloudinaryStorage.ts` uploads and deletes Cloudinary assets.

## Queue Flow

1. An input adapter validates a prompt.
2. The adapter calls `enqueueImageJob`.
3. BullMQ stores the job in Redis.
4. `image.worker.ts` receives the job.
5. The worker calls `ImageGenerationService.processJob`.
6. The service resolves the configured provider.
7. The provider returns one or more local image paths.
8. The storage adapter uploads each image to Cloudinary.
9. The worker returns `ImageJobResult`.
10. Telegram listens to `QueueEvents.completed` and sends URLs back to the user.

`QUEUE_CONCURRENCY=1` is the default because browser automation is stateful. This prevents two prompts from fighting over the same ChatGPT session.

## Provider Abstraction

All image providers implement:

```ts
interface ImageProvider {
  readonly name: ProviderName;
  generate(request: ImageGenerationRequest): Promise<GeneratedImage[]>;
  healthCheck?(): Promise<void>;
  shutdown?(): Promise<void>;
}
```

ChatGPT is implemented with Playwright. Gemini, Ideogram, and Flux are placeholders that fail clearly until implemented. API-based providers can implement the same interface without touching Telegram, BullMQ, Cloudinary, or the worker.

## Browser Lifecycle

`BrowserManager` launches Chromium with `launchPersistentContext(profileDir, ...)`. The profile lives under `profiles/<provider>`, so ChatGPT login cookies remain available between runs.

Important behavior:

- `headless: false` by default.
- One browser context is reused per profile.
- Existing pages are reused when possible.
- Page crashes clear the cached page reference.
- Browser recovery can restart the persistent context.
- Shutdown hooks close the browser cleanly.

For the first run, start the worker locally, log into ChatGPT in the opened browser window, then leave that profile directory intact.

## Resilience Strategy

The ChatGPT provider includes:

- prompt composer selector fallbacks,
- submit selector fallbacks,
- generation state checks,
- image stability checks,
- provider-level retry,
- page refresh recovery,
- browser restart recovery for crash-like failures,
- direct image URL extraction,
- screenshot fallback if direct downloads fail.

Selectors are isolated in `src/providers/chatgpt/selectors.ts`. When ChatGPT changes its UI, update that file first.

## Scaling Approach

For low-frequency personal use, run one worker with `QUEUE_CONCURRENCY=1`.

Future scaling options:

- Run more workers for API providers that do not share browser state.
- Use provider-specific queues if browser providers need isolated sessions.
- Add per-provider concurrency limits.
- Add webhook callbacks for API/n8n callers.
- Store job records in Postgres if Redis job retention is not enough.
- Move browser profiles to persistent VPS disk.

## Future API Migration Strategy

If ChatGPT, Gemini, Ideogram, or Flux expose suitable APIs, add new provider classes implementing `ImageProvider`. Keep the existing queue, input adapters, storage layer, and response layer unchanged.

For example:

```text
src/providers/openai/OpenAIImageProvider.ts
src/providers/gemini/GeminiApiProvider.ts
```

Then register the provider in `providerRegistry.ts` and set `DEFAULT_PROVIDER`.
