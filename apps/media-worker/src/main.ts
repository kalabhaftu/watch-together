import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { Worker, type Job } from 'bullmq';
import { Pool } from 'pg';
import { MEDIA_PROCESSING_QUEUE_NAME } from '../../../packages/contracts/media-processing.js';
import { ensureMediaProcessingInputDirectory, ensureMediaProcessingIpcDirectories, mediaWorkerConfig } from './media-worker-config.js';
import { MediaProbeDispatcher } from './media-probe-dispatcher.js';

const rootEnvFile = resolve(__dirname, '../../../.env');
if (existsSync(rootEnvFile)) loadEnvFile(rootEnvFile);

const CANCELED_ATTEMPT_CLEANUP_INTERVAL_MS = 30_000;

async function bootstrap(): Promise<void> {
  const config = mediaWorkerConfig();
  await ensureMediaProcessingIpcDirectories(config.ipcRoot);
  await ensureMediaProcessingInputDirectory(config.mediaStorageRoot);
  const database = new Pool({
    connectionString: config.databaseUrl,
    max: 2,
    connectionTimeoutMillis: 5_000,
    query_timeout: 10_000,
    statement_timeout: 10_000,
    idleTimeoutMillis: 30_000,
    application_name: 'watch-media-worker',
  });
  const dispatcher = new MediaProbeDispatcher(database, config.ipcRoot);
  const worker = new Worker(
    MEDIA_PROCESSING_QUEUE_NAME,
    (job: Job<unknown>) => dispatcher.process(job),
    {
      connection: config.redis,
      concurrency: 1,
      lockDuration: 180_000,
      maxStalledCount: 1,
    },
  );

  worker.on('error', (error: Error) => {
    console.error(`[media-worker] queue connection error (${safeErrorName(error)})`);
  });
  worker.on('failed', (job, error) => {
    if (!job || job.attemptsMade < Number(job.opts.attempts ?? 1)) return;
    void dispatcher.recordExhaustedJob(job).catch((failure: unknown) => {
      console.error(`[media-worker] failed to persist terminal job state (${safeErrorName(failure)})`);
    });
    console.error(`[media-worker] job exhausted retry budget (${safeErrorName(error)})`);
  });

  let cleanup: Promise<void> | undefined;
  const reconcileCanceledAttempts = () => {
    if (cleanup) return;
    cleanup = dispatcher.reconcileCanceledAttempts()
      .catch((error: unknown) => {
        console.error(`[media-worker] canceled attempt cleanup failed (${safeErrorName(error)})`);
      })
      .finally(() => { cleanup = undefined; });
  };
  const cleanupTimer = setInterval(reconcileCanceledAttempts, CANCELED_ATTEMPT_CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();
  reconcileCanceledAttempts();

  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    if (closing) return closing;
    closing = (async () => {
      clearInterval(cleanupTimer);
      await worker.close();
      await cleanup;
      await database.end();
    })();
    return closing;
  };
  process.once('SIGINT', () => void close().catch((error: unknown) => {
    console.error(`[media-worker] shutdown failed (${safeErrorName(error)})`);
    process.exitCode = 1;
  }));
  process.once('SIGTERM', () => void close().catch((error: unknown) => {
    console.error(`[media-worker] shutdown failed (${safeErrorName(error)})`);
    process.exitCode = 1;
  }));

  await worker.waitUntilReady();
  console.info('[media-worker] queue consumer ready');
}

function safeErrorName(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown';
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(error.name) ? error.name : 'Error';
}

void bootstrap().catch((error: unknown) => {
  console.error(`[media-worker] startup failed (${safeErrorName(error)})`);
  process.exitCode = 1;
});
