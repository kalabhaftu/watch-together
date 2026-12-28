import { createClient } from '@redis/client';

const TIMEOUT_MS = 3_000;
const PUSH = "redis.call('RPUSH',KEYS[1],ARGV[1]); redis.call('LTRIM',KEYS[1],-128,-1); redis.call('EXPIRE',KEYS[1],30); return 1";
const POP = "local a=redis.call('LRANGE',KEYS[1],0,7); redis.call('LTRIM',KEYS[1],8,-1); return a";

function createSignalClient(url: string) {
  return createClient({ url, disableOfflineQueue: true, commandsQueueMaxLength: 256,
    socket: { connectTimeout: TIMEOUT_MS, reconnectStrategy: false } });
}

type SignalClient = ReturnType<typeof createSignalClient>;

/** Bounded, short-lived signaling queues shared by API instances. */
export class RoomP2pSignalStore {
  private client?: SignalClient;
  private connecting?: Promise<SignalClient>;
  private closed = false;

  private async connection(): Promise<SignalClient> {
    if (this.closed) throw new Error('Signal store closed.');
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const url = process.env.REDIS_URL?.trim() ?? '';
      const parsed = new URL(url);
      if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash)
        throw new Error('Invalid signal store configuration.');
      const client = createSignalClient(url);
      client.on('error', () => undefined);
      this.client = client;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Signal connection timed out.')), TIMEOUT_MS);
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

  private async command(args: string[]): Promise<unknown> {
    const client = await this.connection();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        if (client.isOpen) client.destroy();
        reject(new Error('Signal request timed out.'));
      }, TIMEOUT_MS);
      timer.unref();
    });
    try {
      return await Promise.race([
        client.withAbortSignal(AbortSignal.timeout(TIMEOUT_MS)).sendCommand<unknown>(args), deadline,
      ]);
    } finally { if (timer) clearTimeout(timer); }
  }

  async push(key: string, payload: string): Promise<void> {
    if (await this.command(['EVAL', PUSH, '1', key, payload]) !== 1) throw new Error('Invalid signal response.');
  }

  async pop(key: string): Promise<unknown[]> {
    const result = await this.command(['EVAL', POP, '1', key]);
    if (!Array.isArray(result) || result.length > 8) throw new Error('Invalid signal response.');
    return result;
  }

  close(): void {
    this.closed = true;
    if (this.client?.isOpen) this.client.destroy();
  }
}
