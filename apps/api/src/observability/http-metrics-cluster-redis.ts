import { createClient } from '@redis/client';

const RETENTION_SECONDS = 420;
const PREFIX = 'watch:http-metrics:{v1}';
const FIELDS = ['requests', 'clientErrors', 'serverErrors', 'durationMs',
  'latency0', 'latency1', 'latency2', 'latency3', 'latency4', 'latency5', 'latency6'];

// A marker makes retrying a batch safe when Redis accepted it but the response was lost.
const PUBLISH = `
local time = redis.call('TIME')
local now = tonumber(time[1])
local names = {'requests', 'clientErrors', 'serverErrors', 'durationMs',
  'latency0', 'latency1', 'latency2', 'latency3', 'latency4', 'latency5', 'latency6'}
-- Redis scripts do not roll back writes. Reject malformed keys before setting any markers.
for i = 1, #ARGV do
  local bucket, marker = KEYS[(i - 1) * 2 + 1], KEYS[(i - 1) * 2 + 2]
  local bucketType = redis.call('TYPE', bucket).ok
  local markerType = redis.call('TYPE', marker).ok
  if (bucketType ~= 'none' and bucketType ~= 'hash') or
     (markerType ~= 'none' and markerType ~= 'string') then
    return redis.error_reply('Invalid metrics key type')
  end
  if bucketType == 'hash' then
    local values = redis.call('HMGET', bucket, unpack(names))
    for field = 1, #names do
      local value = values[field]
      if value and ((field ~= 4 and not string.match(value, '^%d+$')) or
         not tonumber(value) or tonumber(value) < 0 or tonumber(value) > 1000000000000000) then
        return redis.error_reply('Invalid metrics counter')
      end
    end
  end
end
local acknowledged = {}
for i = 1, #ARGV do
  local data = cjson.decode(ARGV[i])
  local start = tonumber(data[1])
  acknowledged[i] = 0
  if start <= now - ${RETENTION_SECONDS} then
    acknowledged[i] = 1
  elseif start <= now then
    local bucket, marker = KEYS[(i - 1) * 2 + 1], KEYS[(i - 1) * 2 + 2]
    if redis.call('SET', marker, '1', 'NX', 'EX', ${RETENTION_SECONDS}) then
      for field = 1, #data[2] do
        if field == 4 then
          redis.call('HINCRBYFLOAT', bucket, 'durationMs', data[2][field])
        else
          redis.call('HINCRBY', bucket, names[field], data[2][field])
        end
      end
      redis.call('EXPIRE', bucket, ${RETENTION_SECONDS})
    end
    acknowledged[i] = 1
  end
end
return acknowledged
`;

const READ = `
local fields = {'requests', 'clientErrors', 'serverErrors', 'durationMs',
  'latency0', 'latency1', 'latency2', 'latency3', 'latency4', 'latency5', 'latency6'}
local rows = {}
for i = 1, #KEYS do rows[i] = redis.call('HMGET', KEYS[i], unpack(fields)) end
return rows
`;

export type HttpMetricsClusterBucket = { id: string; start: number; values: number[] };

function bucketKey(start: number): string { return `${PREFIX}:bucket:${start}`; }

function createMetricsClient(url: string) {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('Invalid metrics configuration.'); }
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash) {
    throw new Error('Invalid metrics configuration.');
  }
  return createClient({
    url, disableOfflineQueue: true, commandsQueueMaxLength: 16,
    socket: { connectTimeout: 2_000, reconnectStrategy: false },
  });
}

type MetricsClient = ReturnType<typeof createMetricsClient>;

export class RedisHttpMetricsStore {
  private client?: MetricsClient;
  private connecting?: Promise<MetricsClient>;
  private closed = false;

  constructor(private readonly url: string) {}

  private async connection(): Promise<MetricsClient> {
    if (this.closed) throw new Error('Metrics store closed.');
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createMetricsClient(this.url);
      client.on('error', () => undefined);
      this.client = client;
      this.connecting = this.deadline(client.connect(), client).then(() => client)
        .finally(() => { this.connecting = undefined; });
    }
    return this.connecting;
  }

  private async deadline<T>(operation: Promise<T>, client: MetricsClient): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Metrics store timed out.'));
        try { if (client.isOpen) client.destroy(); } catch { /* Already closed. */ }
      }, 2_000);
      timer.unref();
    });
    try { return await Promise.race([operation, timeout]); }
    catch (error) {
      try { if (client.isOpen) client.destroy(); } catch { /* Already closed. */ }
      throw error;
    } finally { if (timer) clearTimeout(timer); }
  }

  async publish(buckets: HttpMetricsClusterBucket[]): Promise<string[]> {
    if (!buckets.length) return [];
    const client = await this.connection();
    const keys = buckets.flatMap(({ id, start }) => [bucketKey(start), `${PREFIX}:sent:${id}`]);
    const args = buckets.map(({ start, values }) => JSON.stringify([start, values]));
    const result: unknown = await this.deadline(client.eval(PUBLISH, { keys, arguments: args }), client);
    if (!Array.isArray(result) || result.length !== buckets.length ||
      result.some((value: unknown) => value !== 0 && value !== 1)) throw new Error('Invalid metrics response.');
    return buckets.filter((_, index) => result[index] === 1).map(({ id }) => id);
  }

  async read(starts: number[]): Promise<number[][]> {
    const client = await this.connection();
    const result: unknown = await this.deadline(client.eval(READ, {
      keys: starts.map(bucketKey), arguments: [],
    }), client);
    if (!Array.isArray(result) || result.length !== starts.length) throw new Error('Invalid metrics response.');
    return result.map((row: unknown) => {
      if (!Array.isArray(row) || row.length !== FIELDS.length) throw new Error('Invalid metrics response.');
      const values = row.map((value: unknown) => value === null ? 0 : Number(value));
      if (values.some((value) => !Number.isFinite(value) || value < 0)) throw new Error('Invalid metrics response.');
      return values;
    });
  }

  close(): void {
    this.closed = true;
    if (this.client?.isOpen) this.client.destroy();
  }
}

