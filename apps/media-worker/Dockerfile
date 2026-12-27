FROM node:24-bookworm-slim

WORKDIR /workspace

RUN corepack enable && corepack prepare pnpm@11.25.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY apps/api/package.json ./apps/api/package.json
COPY apps/media-processor/package.json ./apps/media-processor/package.json
COPY apps/media-worker/package.json ./apps/media-worker/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --filter @watch/media-worker --frozen-lockfile --ignore-scripts

COPY apps/media-worker ./apps/media-worker
COPY packages/contracts/media-library.ts ./packages/contracts/media-library.ts
COPY packages/contracts/media-processing.ts ./packages/contracts/media-processing.ts

RUN pnpm --filter @watch/media-worker build

ENV NODE_ENV=production
USER node
CMD ["node", "apps/media-worker/dist/apps/media-worker/src/main.js"]
