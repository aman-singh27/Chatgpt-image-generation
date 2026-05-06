import { Job } from "bullmq";
import { closeImageQueue, enqueueImageJob, getImageQueue, getImageQueueEvents } from "../src/queue/imageQueue.js";
import { closeRedisConnection } from "../src/queue/redis.js";

const prompt = process.argv.slice(2).join(" ").trim();

if (!prompt) {
  console.error("Usage: npm run test:prompt -- \"cinematic dark japandi interior\"");
  process.exit(1);
}

const queueInfo = await enqueueImageJob({
  prompt,
  source: "terminal"
});

console.log(JSON.stringify(queueInfo, null, 2));
console.log(`Waiting for job ${queueInfo.id} to complete (check worker logs)...`);

const job = await Job.fromId(getImageQueue(), queueInfo.id);
if (job) {
  try {
    const result = await job.waitUntilFinished(getImageQueueEvents());
    console.log("\nJob completed successfully! Result:");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("\nJob failed:", error);
  }
} else {
  console.error("Could not retrieve job from queue.");
}

await closeImageQueue();
await closeRedisConnection();
