module.exports = {
  apps: [
    {
      name: "ai-image-api-bot",
      script: "dist/app.js",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production"
      }
    },
    {
      name: "ai-image-worker",
      script: "dist/workers/image.worker.js",
      instances: 1,
      autorestart: true,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        QUEUE_CONCURRENCY: "1"
      }
    }
  ]
};
