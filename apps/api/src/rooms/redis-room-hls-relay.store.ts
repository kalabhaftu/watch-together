import { ServiceUnavailableException } from '@nestjs/common';
import { createClient, RESP_TYPES } from '@redis/client';
import { ROOM_HLS_MAX_FILE_BYTES } from '../../../../packages/contracts/room-hls-relay.js';
import { ROOM_HLS_REDIS_SCRIPT } from './redis-room-hls-relay.script.js';
import type { RoomHlsRelayStore, RoomHlsStoreCommand, RoomHlsStoreResult } from './room-hls-relay-store.js';

const KEY = 'watch:room-hls-relay:v1';
const TIMEOUT_MS = 3_000;
const STATUSES = new Set<RoomHlsStoreResult['status']>([
  'ok', 'missing', 'changed', 'not-ready', 'capacity', 'too-large', 'file-limit',
]);

function createRelayRedisClient(url: string) {
  return createClient({ url, disableOfflineQueue: true, commandsQueueMaxLength: 64,
    socket: { connectTimeout: TIMEOUT_MS, reconnectStrategy: false } });
}

type RedisClient = ReturnType<typeof createRelayRedisClient>;

export class RedisRoomHlsRelayStore implements RoomHlsRelayStore {
  private client?: RedisClient;
  private connecting?: Promise<RedisClient>;
  private closed = false;

  constructor(private readonly url: string) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') throw new Error();
    } catch { throw new Error('Invalid HLS relay Redis configuration.'); }
  }

  private async connection(): Promise<RedisClient> {
    if (this.closed) throw new Error('Store closed.');
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createRelayRedisClient(this.url);
      client.on('error', () => undefined);
      this.client = client;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Connection timed out.')), TIMEOUT_MS);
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

  async execute(command: RoomHlsStoreCommand): Promise<RoomHlsStoreResult> {
    try {
      const client = await this.connection();
      const request = client.withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer })
        .withAbortSignal(AbortSignal.timeout(TIMEOUT_MS)).sendCommand<unknown>([
          'EVAL', ROOM_HLS_REDIS_SCRIPT, '1', KEY, command.action, command.roomId, command.id,
          command.ownerId, command.current ? '1' : '0', command.name ?? '', command.bytes ?? Buffer.alloc(0),
        ]);
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          if (client.isOpen) client.destroy();
          reject(new Error('Relay request timed out.'));
        }, TIMEOUT_MS);
        timeout.unref();
      });
      const result = await Promise.race([request, deadline]).finally(() => {
        if (timeout) clearTimeout(timeout);
      });
      if (!Array.isArray(result) || !Buffer.isBuffer(result[0])) throw new Error('Invalid response.');
      const status = result[0].toString('utf8') as RoomHlsStoreResult['status'];
      if (!STATUSES.has(status)) throw new Error('Invalid response.');
      if (status === 'ok' && command.action === 'read') {
        if (result.length !== 2 || !Buffer.isBuffer(result[1]) || result[1].length > ROOM_HLS_MAX_FILE_BYTES) {
          throw new Error('Invalid response.');
        }
        return { status, bytes: result[1] };
      }
      if (result.length !== 1) throw new Error('Invalid response.');
      return { status };
    } catch {
      throw new ServiceUnavailableException('HLS relay storage is temporarily unavailable.');
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.client?.isOpen) this.client.destroy();
  }
}
