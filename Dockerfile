FROM mcr.microsoft.com/playwright:v1.56.1-noble AS base

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build
RUN npm prune --omit=dev

RUN mkdir -p /app/profiles /app/temp

CMD ["node", "dist/app.js"]
