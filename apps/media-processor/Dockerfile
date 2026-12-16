FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    MEDIA_STORAGE_PATH=/media \
    MEDIA_PROCESSING_IPC_PATH=/ipc \
    FFPROBE_PATH=/usr/bin/ffprobe

RUN apt-get update \
    && apt-get install --yes --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
COPY packages/contracts/media-processing.ts packages/contracts/media-library.ts ./packages/contracts/
COPY apps/media-processor ./apps/media-processor
USER node
CMD ["node", "--experimental-strip-types", "apps/media-processor/src/main.ts"]
