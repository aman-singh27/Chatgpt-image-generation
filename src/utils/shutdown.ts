import { logger } from "../logger/logger.js";

type ShutdownHandler = () => Promise<void> | void;

const handlers: ShutdownHandler[] = [];
let shuttingDown = false;

export function registerShutdownHandler(handler: ShutdownHandler): void {
  handlers.push(handler);
}

export function installShutdownHooks(): void {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      void shutdown(signal);
    });
  }
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  logger.info({ signal }, "shutting down");

  for (const handler of handlers.reverse()) {
    try {
      await handler();
    } catch (error) {
      logger.error({ err: error }, "shutdown handler failed");
    }
  }

  process.exit(0);
}
