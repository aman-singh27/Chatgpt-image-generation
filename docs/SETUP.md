# AI Image Orchestrator Setup Guide

## Requirements

- Node.js 22 LTS or newer
- npm
- Redis 7+
- Telegram bot token
- Cloudinary account and API credentials
- A ChatGPT account logged in through the persistent Playwright profile

## Install

```bash
npm install
npm run playwright:install
cp .env.example .env
```

On Windows PowerShell:

```powershell
npm install
npm run playwright:install
Copy-Item .env.example .env
```

## Configure Environment

Edit `.env`:

```env
TELEGRAM_BOT_TOKEN=123456:telegram-token
CLOUDINARY_CLOUD_NAME=your-cloud
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
REDIS_URL=redis://localhost:6379
BROWSER_HEADLESS=false
DEFAULT_PROVIDER=chatgpt
```

Optional security setting:

```env
TELEGRAM_ALLOWED_USER_IDS=123456789,987654321
```

If set, only those Telegram users can use the bot.

## Redis Setup

Local Docker Redis:

```bash
docker compose up redis
```

Native Redis on Ubuntu:

```bash
sudo apt update
sudo apt install redis-server
sudo systemctl enable redis-server
sudo systemctl start redis-server
redis-cli ping
```

Expected response:

```text
PONG
```

## Telegram Bot Creation

1. Open Telegram.
2. Search for `@BotFather`.
3. Send `/newbot`.
4. Choose a bot name.
5. Choose a bot username ending in `bot`.
6. Copy the token from BotFather.
7. Put it in `.env` as `TELEGRAM_BOT_TOKEN`.

To find your Telegram user ID, send a message to `@userinfobot` or inspect bot logs after sending `/start`.

## Cloudinary Setup

1. Create an account at Cloudinary.
2. Open the Cloudinary Console Dashboard.
3. Copy:
   - Cloud name
   - API key
   - API secret
4. Put them in `.env`.

Uploads are organized as:

```text
generated/YYYY/MM/DD/
```

Change the prefix with:

```env
CLOUDINARY_FOLDER_PREFIX=generated
```

## First-Time ChatGPT Login

If you encounter Cloudflare CAPTCHA loops or Google OAuth "insecure browser" errors when logging in, use the dedicated Edge-based login script.

Run the login script:

```bash
npx tsx scripts/login.ts
```

When the browser opens:

1. Log into ChatGPT manually.
2. Complete any CAPTCHA, 2FA, or onboarding screens.
3. Confirm the prompt composer is visible.
4. Close the browser window to automatically save your session.

The profile is stored at:

```text
profiles/chatgpt/
```

This is how the system stays logged in between runs. Do not delete `profiles/chatgpt` unless you want to log in again.

## Run Locally

Use three terminals:

Terminal 1, Redis:

```bash
docker compose up redis
```

Terminal 2, worker:

```bash
npm run dev:worker
```

Terminal 3, API and Telegram bot:

```bash
npm run dev
```

The API runs on:

```text
http://localhost:3000
```

## Test From Telegram

Send:

```text
/start
/generate cinematic dark japandi interior
/status <jobId>
```

The bot first replies with `Generating...`, then sends Cloudinary URLs when the worker completes.

## Test From Terminal

Queue a prompt and wait for the result:

```bash
npm run test:prompt -- "cinematic dark japandi interior"
```

The worker must be running separately in another terminal (`npm run dev:worker`).

The script will now wait for the worker to finish and print out the complete result, including the local `file:///` paths or Cloudinary URLs (if configured).

Check status through the API (if the API server is running):

```bash
curl http://localhost:3000/v1/jobs/<jobId>
```

## Test From REST API or n8n

```bash
curl -X POST http://localhost:3000/v1/images/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt":"cinematic dark japandi interior","provider":"chatgpt"}'
```

n8n can call this endpoint with an HTTP Request node. The current API returns a job ID. Add a webhook callback field later if n8n needs async completion pushes.

## Docker Usage

Build and run all services:

```bash
docker compose up --build
```

Services:

- `redis`
- `api-bot`
- `worker`

The compose file mounts:

```text
./profiles:/app/profiles
./temp:/app/temp
```

For first-time ChatGPT login, local non-Docker execution is simpler because `BROWSER_HEADLESS=false` opens a visible Chromium window. On a VPS or container, use a desktop session, VNC, or Xvfb-compatible setup if you need visible browser login.

## Production Build

```bash
npm run build
npm start
```

Worker:

```bash
npm run start:worker
```

API and bot:

```bash
npm run start
```

## PM2

```bash
npm run build
pm2 start ecosystem.config.cjs
pm2 logs
pm2 save
```

## VPS Deployment Notes

1. Provision a VPS with at least 2 GB RAM.
2. Install Node.js 22 LTS.
3. Install Redis or run Redis with Docker.
4. Clone the repo.
5. Create `.env`.
6. Run `npm install`.
7. Run `npm run playwright:install`.
8. Start the worker once in a visible desktop/VNC session to log into ChatGPT.
9. Start API/bot and worker with PM2 or Docker Compose.
10. Persist `profiles/`, `temp/`, and Redis data across deploys.

## Common Playwright Issues

Missing browser binaries:

```bash
npm run playwright:install
```

Linux dependency issues:

```bash
npx playwright install-deps chromium
```

Browser does not open on a server:

- Use a VPS desktop session or VNC for first login.
- Keep `BROWSER_HEADLESS=false` for initial setup.
- After login, you may experiment with `BROWSER_HEADLESS=true`, but browser providers may behave differently.

ChatGPT composer not found:

- Open the persistent profile manually.
- Complete login, 2FA, CAPTCHA, or onboarding.
- Confirm `https://chatgpt.com` shows a usable prompt box.

## Selector Breakage Recovery

ChatGPT changes its UI periodically. Selector fallbacks live in:

```text
src/providers/chatgpt/selectors.ts
```

When generation breaks:

1. Run `npm run dev:worker`.
2. Watch the visible browser.
3. Inspect whether the composer, send button, spinner, or image selector changed.
4. Update the relevant selector list.
5. Prefer role, ARIA, test ID, and stable text selectors.
6. Avoid positional selectors like `div:nth-child(4)`.

## Troubleshooting

`npm run ...` fails on Windows with `ERR_INVALID_ARG_TYPE`:

- Confirm `%COMSPEC%` is set.
- In PowerShell for the current terminal:

```powershell
$env:COMSPEC='C:\Windows\System32\cmd.exe'
```

Then rerun the npm command.

Queue jobs never start:

- Confirm Redis is running.
- Confirm `npm run dev:worker` is running.
- Check `REDIS_URL`.

Telegram does not reply:

- Confirm `TELEGRAM_BOT_TOKEN`.
- Check whether `TELEGRAM_ALLOWED_USER_IDS` excludes your user.
- Check logs for Telegram API errors.

Cloudinary upload fails:

- Confirm `CLOUDINARY_CLOUD_NAME`.
- Confirm `CLOUDINARY_API_KEY`.
- Confirm `CLOUDINARY_API_SECRET`.
- Check Cloudinary account limits.

Generation times out:

- Increase `CHATGPT_GENERATION_TIMEOUT_MS`.
- Check the visible browser for login prompts or UI changes.
- Check whether the provider generated an image but selectors failed.

## Dependency Audit Note

The requested Telegram library, `node-telegram-bot-api`, currently pulls deprecated `request`-family dependencies that npm reports in audit output. This project keeps that library because it is an explicit stack requirement. For a stricter production security posture, replace only the Telegram adapter with a maintained bot library such as `grammY` or `Telegraf`; the queue, worker, provider, and storage layers do not need to change.

## Add Future Providers

1. Create a provider class under `src/providers/<provider>/`.
2. Implement `ImageProvider`.
3. Return local image files as `GeneratedImage[]`.
4. Register it in `src/providers/providerRegistry.ts`.
5. Set `DEFAULT_PROVIDER=<provider>` or pass `provider` in API requests.

Inputs, queue logic, Cloudinary uploads, and Telegram replies do not need to change.
