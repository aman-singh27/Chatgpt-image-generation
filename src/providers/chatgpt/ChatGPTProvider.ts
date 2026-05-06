import fs from "node:fs/promises";
import { request as httpRequest } from "node:https";
import { setTimeout as delay } from "node:timers/promises";
import type { Locator, Page } from "playwright";
import { BrowserManager } from "../../browser/browserManager.js";
import { config } from "../../config/env.js";
import { logger, sanitizePromptForLog } from "../../logger/logger.js";
import type {
  GeneratedImage,
  ImageGenerationRequest,
  ImageProvider
} from "../../types/provider.js";
import { BrowserError, ProviderError } from "../../utils/errors.js";
import { createTempImagePath, ensureDir } from "../../utils/files.js";
import { withRetry } from "../../utils/retry.js";
import { chatGptSelectors } from "./selectors.js";

export class ChatGPTProvider implements ImageProvider {
  readonly name = "chatgpt";
  private readonly browser = BrowserManager.forProfile(config.chatgpt.profileName);

  async generate(request: ImageGenerationRequest): Promise<GeneratedImage[]> {
    logger.info(
      {
        jobId: request.jobId,
        correlationId: request.correlationId,
        prompt: sanitizePromptForLog(request.prompt)
      },
      "chatgpt generation started"
    );

    return withRetry(() => this.generateOnce(request), {
      attempts: 2,
      baseDelayMs: 5_000,
      label: "chatgpt.generate",
      isRetryable: (error) => !(error instanceof ProviderError && !error.retryable)
    });
  }

  async healthCheck(): Promise<void> {
    const page = await this.browser.getPage();
    await page.goto(config.chatgpt.baseUrl, { waitUntil: "domcontentloaded" });
  }

  async shutdown(): Promise<void> {
    await this.browser.close();
  }

  private async generateOnce(request: ImageGenerationRequest): Promise<GeneratedImage[]> {
    let page = await this.browser.getPage();

    try {
      await this.ensureReady(page);
      await this.submitPrompt(page, request.prompt);
      await this.waitForGeneration(page);
      const images = await this.extractImages(page, request);

      if (images.length === 0) {
        throw new ProviderError("ChatGPT generation completed without extractable images", true);
      }

      logger.info({ jobId: request.jobId, count: images.length }, "chatgpt images extracted");
      return images;
    } catch (error) {
      logger.warn({ err: error, jobId: request.jobId }, "chatgpt generation attempt failed");

      if (this.isBrowserRecoveryCandidate(error)) {
        page = await this.browser.restart();
        await page.goto(config.chatgpt.baseUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
      } else {
        await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
      }

      throw error instanceof ProviderError || error instanceof BrowserError
        ? error
        : new ProviderError("ChatGPT provider failed", true, error);
    }
  }

  private async ensureReady(page: Page): Promise<void> {
    await page.goto(config.chatgpt.baseUrl, { waitUntil: "domcontentloaded" });

    const composer = await this.firstVisible(page, chatGptSelectors.composer, 30_000);
    if (!composer) {
      throw new ProviderError(
        "ChatGPT composer was not found. Complete first-time login in the persistent browser profile.",
        false
      );
    }
  }

  private async submitPrompt(page: Page, prompt: string): Promise<void> {
    const composer = await this.firstVisible(page, chatGptSelectors.composer, 30_000);
    if (!composer) {
      throw new ProviderError("ChatGPT prompt composer unavailable", true);
    }

    await composer.click();
    await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
    await page.keyboard.type(`/image ${prompt}`, { delay: 3 });

    const submit = await this.firstVisible(page, chatGptSelectors.submit, 10_000);
    if (submit) {
      await submit.click();
    } else {
      await page.keyboard.press("Enter");
    }

    logger.info({ prompt: sanitizePromptForLog(prompt) }, "chatgpt prompt submitted");
  }

  private async waitForGeneration(page: Page): Promise<void> {
    const startedAt = Date.now();
    const timeoutMs = config.chatgpt.generationTimeoutMs;

    await Promise.race([
      this.waitForAny(page, chatGptSelectors.generating, 20_000).catch(() => undefined),
      this.waitForNewImage(page, 20_000).catch(() => undefined)
    ]);

    while (Date.now() - startedAt < timeoutMs) {
      const hasSpinner = await this.anyVisible(page, chatGptSelectors.generating, 750);
      const hasImage = await this.hasStableGeneratedImage(page);

      if (!hasSpinner && hasImage) {
        await delay(config.chatgpt.stabilizationMs);
        return;
      }

      await delay(2_000);
    }

    throw new ProviderError("Timed out waiting for ChatGPT image generation", true);
  }

  private async extractImages(
    page: Page,
    request: ImageGenerationRequest
  ): Promise<GeneratedImage[]> {
    const urls = await this.extractImageUrls(page);
    const downloaded: GeneratedImage[] = [];

    for (const url of urls.slice(-4)) {
      const localPath = createTempImagePath(this.extensionFromUrl(url));
      try {
        await this.downloadUrl(page, url, localPath);
        downloaded.push({
          provider: this.name,
          localPath,
          sourceUrl: url,
          metadata: { correlationId: request.correlationId }
        });
      } catch (error) {
        logger.warn({ err: error, url }, "chatgpt image download failed");
      }
    }

    if (downloaded.length > 0) {
      return downloaded;
    }

    const screenshot = await this.screenshotFallback(page, request);
    return [screenshot];
  }

  private async extractImageUrls(page: Page): Promise<string[]> {
    const urls = new Set<string>();

    for (const selector of chatGptSelectors.generatedImages) {
      const locator = page.locator(selector);
      const count = await locator.count().catch(() => 0);

      for (let index = 0; index < count; index += 1) {
        const src = await locator.nth(index).getAttribute("src").catch(() => null);
        if (src?.startsWith("http")) {
          urls.add(src);
        }
      }
    }

    return Array.from(urls);
  }

  private async screenshotFallback(
    page: Page,
    request: ImageGenerationRequest
  ): Promise<GeneratedImage> {
    const imageLocator = await this.firstVisible(page, chatGptSelectors.generatedImages, 10_000);
    const localPath = createTempImagePath("png");

    if (imageLocator) {
      await imageLocator.screenshot({ path: localPath });
    } else {
      await page.screenshot({ path: localPath, fullPage: false });
    }

    logger.warn({ jobId: request.jobId }, "using screenshot fallback for chatgpt image");
    return {
      provider: this.name,
      localPath,
      mimeType: "image/png",
      metadata: { fallback: "screenshot", correlationId: request.correlationId }
    };
  }

  private async firstVisible(
    page: Page,
    selectors: readonly string[],
    timeoutMs: number
  ): Promise<Locator | undefined> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      for (const selector of selectors) {
        const locator = page.locator(selector).last();
        if (await locator.isVisible({ timeout: 500 }).catch(() => false)) {
          return locator;
        }
      }
      await delay(500);
    }

    return undefined;
  }

  private async waitForAny(
    page: Page,
    selectors: readonly string[],
    timeoutMs: number
  ): Promise<void> {
    const found = await this.firstVisible(page, selectors, timeoutMs);
    if (!found) {
      throw new ProviderError("None of the expected selectors appeared", true);
    }
  }

  private async anyVisible(
    page: Page,
    selectors: readonly string[],
    timeoutMs: number
  ): Promise<boolean> {
    return Boolean(await this.firstVisible(page, selectors, timeoutMs));
  }

  private async waitForNewImage(page: Page, timeoutMs: number): Promise<void> {
    await this.waitForAny(page, chatGptSelectors.generatedImages, timeoutMs);
  }

  private async hasStableGeneratedImage(page: Page): Promise<boolean> {
    const image = await this.firstVisible(page, chatGptSelectors.generatedImages, 1_000);
    if (!image) {
      return false;
    }

    const boxA = await image.boundingBox().catch(() => null);
    await delay(750);
    const boxB = await image.boundingBox().catch(() => null);

    if (!boxA || !boxB) {
      return false;
    }

    return Math.abs(boxA.width - boxB.width) < 2 && Math.abs(boxA.height - boxB.height) < 2;
  }

  private async downloadUrl(page: Page, url: string, destination: string): Promise<void> {
    await ensureDir(config.tempDir);
    await withRetry(() => this.downloadOnce(page, url, destination), {
      attempts: 3,
      baseDelayMs: 2_000,
      label: "chatgpt.download"
    });
  }

  private async downloadOnce(page: Page, url: string, destination: string): Promise<void> {
    const response = await page.request.get(url, { timeout: 60000 });
    if (!response.ok()) {
      throw new ProviderError(`Image download failed with status ${response.status()}`, true);
    }
    const buffer = await response.body();
    await fs.writeFile(destination, buffer);
  }

  private extensionFromUrl(url: string): string {
    if (url.includes(".webp")) return "webp";
    if (url.includes(".jpg") || url.includes(".jpeg")) return "jpg";
    if (url.includes(".png")) return "png";
    return "png";
  }

  private isBrowserRecoveryCandidate(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /Target closed|browser has been closed|crash|ECONNRESET/i.test(message);
  }
}
