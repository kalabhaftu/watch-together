import { ServiceUnavailableException } from '@nestjs/common';
import { createClient } from '@redis/client';
import { MAX_ROOM_VIEWER_PLAYHEADS, ROOM_VIEWER_PLAYHEAD_TTL_MS } from '../../../../packages/contracts/room-viewer-playheads.js';
import type { ViewerPlayheadStore, ViewerReport } from './viewer-playhead-store.js';

// One hash per room. The revision and all reports change atomically. Redis TIME
// keeps expiry and observation times consistent across API replicas.
const REPORT_SCRIPT = `
local key = KEYS[1]
local revision = tonumber(ARGV[1])
local action = ARGV[2]
local user = ARGV[3]
local ttl = tonumber(ARGV[5])
local maximum = tonumber(ARGV[6])
local current = tonumber(redis.call('HGET', key, 'revision'))
if current and current > revision then
  if action == 'put' then return {'conflict'} end
  return {'ok'}
end
if current and current < revision then
  redis.call('DEL', key)
  current = nil
end
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local entries = redis.call('HGETALL', key)
local count = 0
local oldest = nil
local oldestTime = nil
for i = 1, #entries, 2 do
  local field = entries[i]
  if string.sub(field, 1, 2) == 'v:' then
    local _, observed = string.match(entries[i + 1], '^(%d+):(%d+)$')
    observed = tonumber(observed)
    if not observed or now - observed >= ttl then
      redis.call('HDEL', key, field)
    else
      count = count + 1
      if not oldestTime or observed < oldestTime then oldest = field; oldestTime = observed end
    end
  end
end
if action == 'put' then
  local field = 'v:' .. user
  if redis.call('HEXISTS', key, field) == 0 and count >= maximum and oldest then redis.call('HDEL', key, oldest) end
  redis.call('HSET', key, 'revision', ARGV[1], field, ARGV[4] .. ':' .. string.format('%.0f', now))
  redis.call('PEXPIRE', key, ttl)
elseif action == 'clear' then
  redis.call('HDEL', key, 'v:' .. user)
end
local result = {'ok'}
entries = redis.call('HGETALL', key)
for i = 1, #entries, 2 do
  if string.sub(entries[i], 1, 2) == 'v:' then
    local position, observed = string.match(entries[i + 1], '^(%d+):(%d+)$')
    if position and observed then
      table.insert(result, string.sub(entries[i], 3))
      table.insert(result, position)
      table.insert(result, observed)
    end
  end
end
return result
`;

function createViewerRedisClient(url: string) {
  return createClient({
    url,
    disableOfflineQueue: true,
    commandsQueueMaxLength: 256,
    socket: { connectTimeout: 2_000, reconnectStrategy: false },
  });
}

type RedisClient = ReturnType<typeof createViewerRedisClient>;

export class RedisViewerPlayheadStore implements ViewerPlayheadStore {
  private client?: RedisClient;
  private connecting?: Promise<RedisClient>;
  private closed = false;

  constructor(private readonly url: string) {}

  private async connection(): Promise<RedisClient> {
    if (this.closed) throw new Error('Store closed.');
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createViewerRedisClient(this.url);
      client.on('error', () => undefined);
      this.client = client;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Store connection timed out.')), 3_000);
        timeout.unref();
      });
      this.connecting = Promise.race([client.connect(), deadline]).then(() => client).catch((error: unknown) => {
        if (client.isOpen) client.destroy();
        throw error;
      }).finally(() => {
        if (timeout) clearTimeout(timeout);
        this.connecting = undefined;
      });
    }
    return this.connecting;
  }

  private async run(roomId: string, revision: number, action: string, userId = '', positionMs = 0) {
    try {
      const client = await this.connection();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          if (client.isOpen) client.destroy();
          reject(new Error('Store request timed out.'));
        }, 2_000);
        timeout.unref();
      });
      const command = client.withAbortSignal(AbortSignal.timeout(2_000)).eval(REPORT_SCRIPT, {
        keys: [`watch:viewer-playheads:v1:${roomId}`],
        arguments: [String(revision), action, userId, String(positionMs),
          String(ROOM_VIEWER_PLAYHEAD_TTL_MS), String(MAX_ROOM_VIEWER_PLAYHEADS)],
      });
      const result = await Promise.race([command, deadline]).finally(() => {
        if (timeout) clearTimeout(timeout);
      });
      if (!Array.isArray(result)) throw new Error('Invalid store response.');
      if (result[0] === 'conflict') return null;
      if (result[0] !== 'ok' || (result.length - 1) % 3 !== 0 || result.length > 1 + MAX_ROOM_VIEWER_PLAYHEADS * 3) {
        throw new Error('Invalid store response.');
      }
      const reports: ViewerReport[] = [];
      for (let i = 1; i < result.length; i += 3) {
        const userId = String(result[i]);
        const positionMs = Number(result[i + 1]);
        const observedAt = Number(result[i + 2]);
        if (!Number.isSafeInteger(positionMs) || !Number.isSafeInteger(observedAt)) throw new Error('Invalid store response.');
        reports.push({ userId, positionMs, observedAt });
      }
      return reports;
    } catch {
      throw new ServiceUnavailableException('Viewer playheads are temporarily unavailable.');
    }
  }

  async read(roomId: string, revision: number) { return await this.run(roomId, revision, 'read') ?? []; }
  async write(roomId: string, revision: number, userId: string, positionMs: number) {
    return this.run(roomId, revision, 'put', userId, positionMs);
  }
  async clear(roomId: string, revision: number, userId: string) { await this.run(roomId, revision, 'clear', userId); }
  async close() {
    this.closed = true;
    if (this.client?.isOpen) this.client.destroy();
  }
}
