import { createHash } from 'node:crypto';
import { createClient } from '@redis/client';

const CONSUME = `
local bucket, index = KEYS[1], KEYS[2]
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local count = tonumber(redis.call('GET', bucket))
if count then
  if count >= tonumber(ARGV[1]) then return 0 end
  redis.call('INCR', bucket)
  return 1
end
redis.call('ZREMRANGEBYSCORE', index, '-inf', now)
if redis.call('ZCARD', index) >= tonumber(ARGV[3]) then return 0 end
redis.call('SET', bucket, 1, 'PX', ARGV[2])
redis.call('ZADD', index, now + tonumber(ARGV[2]), bucket)
redis.call('PEXPIRE', index, 86400000)
return 1
`;

const RESET = `
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[2], KEYS[1])
return 1
`;

export function authLimitIdentity(scope: string, identity: string): string {
  return createHash('sha256').update(JSON.stringify([scope, identity]), 'utf8').digest('hex');
}

function createLimitClient(url: string) {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('Invalid rate limit configuration.'); }
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash) {
    throw new Error('Invalid rate limit configuration.');
  }
  return createClient({
    url, disableOfflineQueue: true, commandsQueueMaxLength: 256,
    socket: { connectTimeout: 2_000, reconnectStrategy: false },
  });
}

type LimitClient = ReturnType<typeof createLimitClient>;

export class RedisAuthRateLimits {
  private client?: LimitClient;
  private connecting?: Promise<LimitClient>;
  private closed = false;

  constructor(private readonly url: string) {}

  private async connection(): Promise<LimitClient> {
    if (this.closed) throw new Error('Rate limit store closed.');
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createLimitClient(this.url);
      client.on('error', () => undefined);
      this.client = client;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Rate limit connection timed out.')), 3_000);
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

  async consume(scope: string, identityHash: string, limit: number, windowMs: number, maxBuckets: number): Promise<boolean> {
    const result = await this.evaluate(CONSUME, scope, identityHash, [String(limit), String(windowMs), String(maxBuckets)]);
    if (result !== 0 && result !== 1) throw new Error('Invalid rate limit response.');
    return result === 1;
  }

  async reset(scope: string, identityHash: string): Promise<void> {
    if (await this.evaluate(RESET, scope, identityHash, []) !== 1) throw new Error('Invalid rate limit response.');
  }

  async isReady(): Promise<boolean> {
    try {
      // Exercise the same connection and script permissions used by rate limiting.
      return await this.evaluate("return redis.call('PING')", 'readiness', authLimitIdentity('readiness', 'api'), []) === 'PONG';
    } catch {
      return false;
    }
  }

  private async evaluate(script: string, scope: string, identityHash: string, args: string[]): Promise<unknown> {
    const client = await this.connection();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Rate limit store timed out.'));
        try { if (client.isOpen) client.destroy(); } catch { /* Already closed. */ }
      }, 2_000);
      timer.unref();
    });
    const command = client.withAbortSignal(AbortSignal.timeout(2_000)).eval(script, {
      keys: [`watch:auth-limit:{shared}:${identityHash}`, `watch:auth-limit:{shared}:index:${authLimitIdentity('scope', scope)}`],
      arguments: args,
    });
    return Promise.race([command, deadline]).finally(() => { if (timer) clearTimeout(timer); });
  }

  close() {
    this.closed = true;
    if (this.client?.isOpen) this.client.destroy();
  }
}
