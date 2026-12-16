export type MediaProcessingRedisConnection = {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db?: number;
  tls?: Record<string, never>;
  maxRetriesPerRequest: null;
};

export function mediaProcessingRedisConnection(value: string | undefined): MediaProcessingRedisConnection | null {
  if (!value?.trim()) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('REDIS_URL must be a valid Redis connection URL.');
  }
  if ((url.protocol !== 'redis:' && url.protocol !== 'rediss:') || !url.hostname || url.search || url.hash) {
    throw new Error('REDIS_URL must use redis:// or rediss:// without query parameters.');
  }
  const path = url.pathname.replace(/^\//, '');
  if (path && !/^\d+$/.test(path)) throw new Error('REDIS_URL database path must be a non-negative integer.');
  let username: string | undefined;
  let password: string | undefined;
  try {
    username = url.username ? decodeURIComponent(url.username) : undefined;
    password = url.password ? decodeURIComponent(url.password) : undefined;
  } catch {
    throw new Error('REDIS_URL credentials are malformed.');
  }
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
    ...(path ? { db: Number(path) } : {}),
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}
