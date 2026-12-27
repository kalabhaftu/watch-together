import { randomUUID } from 'node:crypto';
import { createClient } from '@redis/client';
import { MAX_YOUTUBE_QUOTA_USERS, YOUTUBE_QUOTAS, youtubeQuotaDay, type YouTubeQuotaFeature } from './youtube-quota.js';

// All keys share a hash tag, so the operation is atomic on Redis Cluster too.
const CONSUME = `
local daily, users, account = KEYS[1], KEYS[2], KEYS[3]
local time = redis.call('TIME')
local seconds = tonumber(time[1])
local now = seconds * 1000 + math.floor(tonumber(time[2]) / 1000)
local day = math.floor((seconds + tonumber(ARGV[2])) / 86400)
if day ~= tonumber(ARGV[1]) then return {2, time[1]} end
local dailyLimit, userLimit, window, maxUsers = tonumber(ARGV[3]), tonumber(ARGV[4]), tonumber(ARGV[5]), tonumber(ARGV[6])
local previous = tonumber(redis.call('HGET', daily, 'day'))
if previous and previous > day then return {0} end
if previous ~= day then
  redis.call('DEL', daily)
  redis.call('HSET', daily, 'day', day, 'count', 0)
end
local count = tonumber(redis.call('HGET', daily, 'count') or '0')
if count >= dailyLimit then return {0} end
if window == 0 then
  local field = 'u:' .. ARGV[7]
  local used = tonumber(redis.call('HGET', daily, field) or '0')
  if used >= userLimit then return {0} end
  redis.call('HINCRBY', daily, field, 1)
else
  redis.call('ZREMRANGEBYSCORE', users, '-inf', now - window)
  redis.call('ZREMRANGEBYSCORE', account, '-inf', now - window)
  local known = redis.call('ZSCORE', users, ARGV[7])
  if not known and redis.call('ZCARD', users) >= maxUsers then return {0} end
  if redis.call('ZCARD', account) >= userLimit then return {0} end
  redis.call('ZADD', account, now, ARGV[8])
  redis.call('ZADD', users, now, ARGV[7])
  redis.call('PEXPIRE', account, window)
  redis.call('PEXPIRE', users, window)
end
redis.call('HINCRBY', daily, 'count', 1)
redis.call('PEXPIRE', daily, 172800000)
return {1}
`;

function createQuotaClient(url: string) {
  const parsed = new URL(url);
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash) {
    throw new Error('Invalid Redis configuration.');
  }
  return createClient({
    url, disableOfflineQueue: true, commandsQueueMaxLength: 256,
    socket: { connectTimeout: 2_000, reconnectStrategy: false },
  });
}

type QuotaClient = ReturnType<typeof createQuotaClient>;

export class RedisYouTubeQuota {
  private client?: QuotaClient;
  private connecting?: Promise<QuotaClient>;
  private closed = false;

  constructor(private readonly url: string) {}

  private async connection(): Promise<QuotaClient> {
    if (this.closed) throw new Error('Quota store closed.');
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createQuotaClient(this.url);
      client.on('error', () => undefined);
      this.client = client;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Quota connection timed out.')), 3_000);
        timer.unref();
      });
      this.connecting = Promise.race([client.connect(), deadline]).then(() => client).catch((error: unknown) => {
        if (client.isOpen) client.destroy();
        throw error;
      }).finally(() => {
        if (timer) clearTimeout(timer);
        this.connecting = undefined;
      });
    }
    return this.connecting;
  }

  async consume(feature: YouTubeQuotaFeature, userId: string): Promise<boolean> {
    const client = await this.connection();
    const limits = YOUTUBE_QUOTAS[feature];
    const prefix = `watch:{youtube-quota:${feature}}`;
    let now = Date.now();
    for (let attempt = 0; attempt < 3; attempt++) {
      const { day, offsetSeconds } = youtubeQuotaDay(now);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          if (client.isOpen) client.destroy();
          reject(new Error('Quota store timed out.'));
        }, 2_000);
        timer.unref();
      });
      const command = client.withAbortSignal(AbortSignal.timeout(2_000)).eval(CONSUME, {
        keys: [`${prefix}:daily`, `${prefix}:users`, `${prefix}:user:${userId}`],
        arguments: [String(day), String(offsetSeconds), String(limits.daily), String(limits.user),
          String(limits.windowMs), String(MAX_YOUTUBE_QUOTA_USERS), userId, randomUUID()],
      });
      const result = await Promise.race([command, deadline]).finally(() => { if (timer) clearTimeout(timer); });
      if (!Array.isArray(result)) throw new Error('Invalid quota response.');
      if (result[0] === 1) return true;
      if (result[0] === 0) return false;
      if (result[0] !== 2 || !/^\d+$/u.test(String(result[1]))) throw new Error('Invalid quota response.');
      now = Number(result[1]) * 1000;
    }
    throw new Error('Quota clock unavailable.');
  }

  async close() {
    this.closed = true;
    if (this.client?.isOpen) this.client.destroy();
  }
}
