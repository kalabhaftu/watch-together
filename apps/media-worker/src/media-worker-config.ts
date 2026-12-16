import type { ConnectionOptions } from 'bullmq';
import { lstat, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export type MediaWorkerConfig = {
  databaseUrl: string;
  redis: ConnectionOptions;
  ipcRoot: string;
  mediaStorageRoot: string;
};

export function mediaWorkerConfig(environment: NodeJS.ProcessEnv = process.env): MediaWorkerConfig {
  const databaseUrl = environment.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('DATABASE_URL is required by the media worker.');
  const parsedDatabaseUrl = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol) || !parsedDatabaseUrl.hostname) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }

  const redisUrl = environment.REDIS_URL?.trim();
  if (!redisUrl) throw new Error('REDIS_URL is required by the media worker.');
  const parsedRedisUrl = new URL(redisUrl);
  if (!['redis:', 'rediss:'].includes(parsedRedisUrl.protocol) || !parsedRedisUrl.hostname) {
    throw new Error('REDIS_URL must use redis:// or rediss://.');
  }
  const databaseIndex = parsedRedisUrl.pathname.slice(1);
  if (databaseIndex && !/^\d+$/.test(databaseIndex)) throw new Error('REDIS_URL database index is invalid.');

  const configuredIpcRoot = environment.MEDIA_PROCESSING_IPC_PATH?.trim();
  const ipcRoot = configuredIpcRoot || resolve(process.cwd(), '../../.data/media-processing');
  const configuredStorageRoot = environment.MEDIA_STORAGE_PATH?.trim();
  const mediaStorageRoot = configuredStorageRoot || resolve(process.cwd(), '../../.data/media');

  return {
    databaseUrl,
    redis: {
      host: parsedRedisUrl.hostname,
      port: parsedRedisUrl.port ? Number(parsedRedisUrl.port) : 6379,
      username: parsedRedisUrl.username ? decodeURIComponent(parsedRedisUrl.username) : undefined,
      password: parsedRedisUrl.password ? decodeURIComponent(parsedRedisUrl.password) : undefined,
      db: databaseIndex ? Number(databaseIndex) : 0,
      tls: parsedRedisUrl.protocol === 'rediss:' ? {} : undefined,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    },
    ipcRoot: resolve(ipcRoot),
    mediaStorageRoot: resolve(mediaStorageRoot),
  };
}

export async function ensureMediaProcessingIpcDirectories(ipcRoot: string): Promise<void> {
  await ensurePrivateDirectory(ipcRoot);
  for (const name of ['cancel', 'outbox']) {
    await ensurePrivateDirectory(join(ipcRoot, name));
  }
}

export async function ensureMediaProcessingInputDirectory(storageRoot: string): Promise<void> {
  await ensurePrivateDirectory(storageRoot);
  await ensurePrivateDirectory(join(storageRoot, '.processing-input'));
}

async function ensurePrivateDirectory(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: 0o700 });
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) {
    throw new Error('MEDIA_PROCESSING_IPC_PATH must contain real directories only.');
  }
}
