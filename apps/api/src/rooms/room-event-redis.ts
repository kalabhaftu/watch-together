import { randomUUID } from 'node:crypto';
import { createClient } from '@redis/client';
import { isSharedBrowserUuid } from '../../../../packages/contracts/shared-browser.js';

const CHANNEL = 'watch:room-events:v1';
type SimpleKind = 'snapshot' | 'queue' | 'message-change' | 'message-reactions' | 'message-reads' | 'members' | 'revoke-room';
export type RoomRelayEvent =
  | { kind: SimpleKind; roomId: string }
  | { kind: 'messages'; roomId: string; sequence: number }
  | { kind: 'revoke-user'; roomId: string; userId: string }
  | { kind: 'typing'; roomId: string; userId: string; isTyping: boolean; at: number };

function createRoomRedisClient(url: string) {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('Invalid room event transport configuration.'); }
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash) {
    throw new Error('Invalid room event transport configuration.');
  }
  return createClient({
    url, disableOfflineQueue: true, commandsQueueMaxLength: 256,
    socket: { connectTimeout: 2_000, reconnectStrategy: (retries) => Math.min(250 * 2 ** Math.min(retries, 5), 5_000) },
  });
}

type RoomRedisClient = ReturnType<typeof createRoomRedisClient>;

function readRelay(value: unknown): { origin: string; event: RoomRelayEvent } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const envelope = value as Record<string, unknown>;
  if (typeof envelope.origin !== 'string' || !isSharedBrowserUuid(envelope.origin) ||
    !envelope.event || typeof envelope.event !== 'object' || Array.isArray(envelope.event)) return null;
  const event = envelope.event as Record<string, unknown>;
  if (!isSharedBrowserUuid(event.roomId)) return null;
  const roomId = event.roomId.toLowerCase();
  const kind = event.kind;
  if (kind === 'snapshot' || kind === 'queue' || kind === 'message-change' || kind === 'message-reactions' || kind === 'message-reads' ||
    kind === 'members' || kind === 'revoke-room') return { origin: envelope.origin, event: { kind, roomId } };
  if (kind === 'messages' && typeof event.sequence === 'number' && Number.isSafeInteger(event.sequence) && event.sequence > 0) {
    return { origin: envelope.origin, event: { kind, roomId, sequence: event.sequence } };
  }
  if (kind === 'revoke-user' && isSharedBrowserUuid(event.userId)) {
    return { origin: envelope.origin, event: { kind, roomId, userId: event.userId.toLowerCase() } };
  }
  if (kind === 'typing' && isSharedBrowserUuid(event.userId) && typeof event.isTyping === 'boolean' &&
    typeof event.at === 'number' && Number.isSafeInteger(event.at) && Math.abs(Date.now() - event.at) < 15_000) {
    return { origin: envelope.origin, event: { kind, roomId, userId: event.userId.toLowerCase(), isTyping: event.isTyping, at: event.at } };
  }
  return null;
}

export class RoomEventRedis {
  private readonly origin = randomUUID();
  private publisher?: RoomRedisClient;
  private subscriber?: RoomRedisClient;
  private closed = false;
  private subscribed = false;
  private generation = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private startupTimer?: ReturnType<typeof setTimeout>;
  private retries = 0;
  private inFlight = 0;
  private wasReady = false;

  constructor(private readonly url: string) {}

  get ready() { return !this.closed && this.subscribed && !!this.publisher?.isReady && !!this.subscriber?.isReady; }

  start(receive: (event: RoomRelayEvent) => void, disconnected: () => void, reconnected: () => void) {
    const restart = (generation: number) => {
      if (this.closed || generation !== this.generation) return;
      this.generation++;
      this.subscribed = false;
      if (this.startupTimer) clearTimeout(this.startupTimer);
      this.startupTimer = undefined;
      disconnected();
      this.destroyClients();
      const delay = Math.min(250 * 2 ** Math.min(this.retries++, 5), 5_000);
      this.retryTimer = setTimeout(() => { this.retryTimer = undefined; connect(); }, delay);
      this.retryTimer.unref();
    };
    const connect = () => {
      if (this.closed) return;
      const generation = ++this.generation;
      const publisher = createRoomRedisClient(this.url);
      const subscriber = publisher.duplicate();
      this.startupTimer = setTimeout(() => restart(generation), 5_000);
      this.startupTimer.unref();
      this.publisher = publisher;
      this.subscriber = subscriber;
      publisher.on('error', () => undefined);
      subscriber.on('error', () => undefined);
      publisher.on('reconnecting', () => restart(generation));
      subscriber.on('reconnecting', () => restart(generation));
      void Promise.all([publisher.connect(), subscriber.connect()]).then(async () => {
        if (generation !== this.generation || this.closed) return;
        await subscriber.subscribe(CHANNEL, (message) => {
          if (message.length > 1024) return;
          try {
            const parsed = readRelay(JSON.parse(message) as unknown);
            if (parsed && parsed.origin !== this.origin) receive(parsed.event);
          } catch { /* Ignore malformed relay messages. */ }
        });
        if (generation !== this.generation || this.closed) return;
        if (this.startupTimer) clearTimeout(this.startupTimer);
        this.startupTimer = undefined;
        this.subscribed = true;
        this.retries = 0;
        if (this.wasReady) reconnected();
        this.wasReady = true;
      }).catch(() => restart(generation));
    };
    // Validate configuration synchronously before scheduling any retry.
    connect();
    this.restartPublisher = () => restart(this.generation);
  }

  private restartPublisher?: () => void;

  private destroyClients() {
    if (this.publisher?.isOpen) this.publisher.destroy();
    if (this.subscriber?.isOpen) this.subscriber.destroy();
    this.publisher = undefined;
    this.subscriber = undefined;
  }

  publish(event: RoomRelayEvent) {
    const publisher = this.publisher;
    if (this.closed || !publisher?.isReady) return;
    if (this.inFlight >= 128) { this.restartPublisher?.(); return; }
    this.inFlight++;
    const generation = this.generation;
    const timer = setTimeout(() => {
      if (generation === this.generation) this.restartPublisher?.();
    }, 2_000);
    timer.unref();
    void publisher.withAbortSignal(AbortSignal.timeout(2_000))
      .publish(CHANNEL, JSON.stringify({ origin: this.origin, event }))
      .catch(() => { if (generation === this.generation) this.restartPublisher?.(); })
      .finally(() => { clearTimeout(timer); this.inFlight--; });
  }

  close() {
    this.closed = true;
    this.generation++;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.destroyClients();
  }
}
