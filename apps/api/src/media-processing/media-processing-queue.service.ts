import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Queue } from 'bullmq';
import { MEDIA_PROCESSING_QUEUE_NAME, type MediaProbeJobPayload } from '../../../../packages/contracts/media-processing.js';
import { mediaProcessingRedisConnection } from './media-processing-redis.js';

@Injectable()
export class MediaProcessingQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(MediaProcessingQueueService.name);
  private readonly queue: Queue<MediaProbeJobPayload> | undefined;
  private healthProbe: Promise<boolean> | undefined;

  constructor() {
    if (process.env.MEDIA_PROCESSING_ENABLED !== 'true') return;
    const connection = mediaProcessingRedisConnection(process.env.REDIS_URL);
    if (!connection) return;
    this.queue = new Queue<MediaProbeJobPayload>(MEDIA_PROCESSING_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2_000 },
        removeOnComplete: { count: 500 },
        removeOnFail: true,
      },
    });
    this.queue.on('error', (error: unknown) => {
      this.logger.warn(`Media-processing queue is unavailable${redisErrorCode(error)}.`);
    });
  }

  isConfigured(): boolean {
    return this.queue !== undefined;
  }

  async health(): Promise<'ready' | 'unavailable' | 'not-configured'> {
    const queue = this.queue;
    if (!queue) return 'not-configured';
    if (!this.healthProbe) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), 2_000);
        timer.unref?.();
      });
      // BullMQ's Redis adapter exposes GET but no PING. A read of an unused
      // health key verifies a Redis round trip without changing queue state.
      const roundTrip = queue.getBackend().client
        .then(async (client) => { await client.get(`${queue.qualifiedName}:health-check`); return true; })
        .catch(() => false);
      this.healthProbe = Promise.race([roundTrip, timeout]).finally(() => {
        if (timer) clearTimeout(timer);
      });
      // Retain the bounded result until the underlying command settles. A
      // disconnected client can otherwise accumulate commands after timeouts.
      void roundTrip.then(() => { this.healthProbe = undefined; });
    }
    return (await this.healthProbe) ? 'ready' : 'unavailable';
  }

  async enqueue(payload: MediaProbeJobPayload): Promise<boolean> {
    if (!this.queue) return false;
    await this.queue.add('probe', payload, { jobId: payload.jobId });
    return true;
  }

  async remove(jobId: string): Promise<boolean> {
    if (!this.queue) return false;
    const job = await this.queue.getJob(jobId);
    if (!job) return true;
    await job.remove();
    return true;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.queue?.close();
  }
}

function redisErrorCode(error: unknown): string {
  if (typeof error !== 'object' || error === null || !('code' in error)) return '.';
  const code = error.code;
  return typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code) ? ` (${code}).` : '.';
}
