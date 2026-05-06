import express from "express";
import { pinoHttp } from "pino-http";
import { z } from "zod";
import { config } from "../config/env.js";
import { logger } from "../logger/logger.js";
import { closeImageQueue, enqueueImageJob, getImageQueue } from "../queue/imageQueue.js";
import { closeRedisConnection } from "../queue/redis.js";
import { getProviderRegistry } from "../providers/providerRegistry.js";
import { installShutdownHooks, registerShutdownHandler } from "../utils/shutdown.js";

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(pinoHttp({ logger }));

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  provider: z.string().optional(),
  source: z.enum(["api", "webhook", "terminal"]).default("api")
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    providers: getProviderRegistry().list()
  });
});

app.post("/v1/images/generate", async (req, res, next) => {
  try {
    const body = generateSchema.parse(req.body);
    const enqueueInput: Parameters<typeof enqueueImageJob>[0] = {
      prompt: body.prompt,
      source: body.source
    };
    if (body.provider) {
      enqueueInput.provider = body.provider;
    }

    const job = await enqueueImageJob(enqueueInput);

    res.status(202).json({
      jobId: job.id,
      requestId: job.requestId,
      statusUrl: `/v1/jobs/${job.id}`
    });
  } catch (error) {
    next(error);
  }
});

app.get("/v1/jobs/:id", async (req, res, next) => {
  try {
    const job = await getImageQueue().getJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: "job_not_found" });
      return;
    }

    const state = await job.getState();
    res.json({
      id: job.id,
      state,
      progress: job.progress,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      returnvalue: job.returnvalue
    });
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: "validation_error", details: error.flatten() });
    return;
  }

  logger.error({ err: error }, "api request failed");
  res.status(500).json({ error: "internal_error" });
});

const server = app.listen(config.app.port, () => {
  logger.info({ port: config.app.port }, "api server started");
});

registerShutdownHandler(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  await closeImageQueue();
  await closeRedisConnection();
});

installShutdownHooks();

export { app };
