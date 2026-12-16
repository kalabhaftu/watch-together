FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    MEDIA_PROCESSING_INPUT_PATH=/input \
    MEDIA_PROCESSING_IPC_PATH=/ipc \
    FFPROBE_PATH=/usr/bin/ffprobe \
    FFMPEG_PATH=/usr/bin/ffmpeg

RUN apt-get update \
    && apt-get install --yes --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
COPY packages/contracts/media-processing.ts packages/contracts/media-library.ts ./packages/contracts/
COPY apps/media-processor ./apps/media-processor
USER node
CMD ["node", "--experimental-strip-types", "apps/media-processor/src/main.ts"]
