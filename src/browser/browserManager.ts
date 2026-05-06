import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import { config } from "../config/env.js";
import { logger } from "../logger/logger.js";
import { BrowserError } from "../utils/errors.js";
import { ensureDir } from "../utils/files.js";

export class BrowserManager {
  private static instances = new Map<string, BrowserManager>();
  private context: BrowserContext | undefined;
  private page: Page | undefined;
  private launching: Promise<BrowserContext> | undefined;

  private constructor(private readonly profileName: string) {}

  static forProfile(profileName: string): BrowserManager {
    const existing = BrowserManager.instances.get(profileName);
    if (existing) {
      return existing;
    }
    const manager = new BrowserManager(profileName);
    BrowserManager.instances.set(profileName, manager);
    return manager;
  }

  async getPage(): Promise<Page> {
    const context = await this.getContext();

    if (this.page?.isClosed() === false) {
      return this.page;
    }

    const pages = context.pages().filter((candidate) => !candidate.isClosed());
    this.page = pages[0] ?? (await context.newPage());
    this.configurePage(this.page);
    return this.page;
  }

  async restart(): Promise<Page> {
    logger.warn({ profileName: this.profileName }, "restarting browser context");
    await this.close();
    return this.getPage();
  }

  async close(): Promise<void> {
    const context = this.context;
    this.context = undefined;
    this.page = undefined;
    this.launching = undefined;

    if (context) {
      await context.close().catch((error) => {
        logger.warn({ err: error, profileName: this.profileName }, "browser context close failed");
      });
    }
  }

  private async getContext(): Promise<BrowserContext> {
    if (this.context) {
      return this.context;
    }

    if (!this.launching) {
      this.launching = this.launchContext();
    }

    this.context = await this.launching;
    return this.context;
  }

  private async launchContext(): Promise<BrowserContext> {
    const profileDir = path.join(config.browser.profileRoot, this.profileName);
    await ensureDir(profileDir);
    await fs.access(profileDir).catch(async () => ensureDir(profileDir));

    logger.info(
      {
        profileName: this.profileName,
        profileDir,
        headless: config.browser.headless
      },
      "launching persistent browser context"
    );

    try {
      const context = await chromium.launchPersistentContext(profileDir, {
        channel: "msedge",
        headless: config.browser.headless,
        args: ["--disable-blink-features=AutomationControlled"],
        ignoreDefaultArgs: ["--enable-automation"],
        slowMo: config.browser.slowMoMs,
        acceptDownloads: true,
        viewport: { width: 1440, height: 1000 }
      });

      context.setDefaultTimeout(config.browser.defaultTimeoutMs);
      context.setDefaultNavigationTimeout(config.browser.defaultTimeoutMs);
      context.on("close", () => {
        logger.warn({ profileName: this.profileName }, "browser context closed");
        this.context = undefined;
        this.page = undefined;
        this.launching = undefined;
      });

      return context;
    } catch (error) {
      this.launching = undefined;
      throw new BrowserError("Failed to launch persistent browser context", true, error);
    }
  }

  private configurePage(page: Page): void {
    page.setDefaultTimeout(config.browser.defaultTimeoutMs);
    page.setDefaultNavigationTimeout(config.browser.defaultTimeoutMs);
    page.on("pageerror", (error) => logger.warn({ err: error }, "browser page error"));
    page.on("crash", () => {
      logger.error({ profileName: this.profileName }, "browser page crashed");
      this.page = undefined;
    });
  }
}
