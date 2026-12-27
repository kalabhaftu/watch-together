import { Logger } from '@nestjs/common';
import { createClient } from '@redis/client';
import { randomUUID } from 'node:crypto';
import {
  readDirectMessageMessageChangeEvent, readDirectMessageMessagesChangedEvent,
  readDirectMessageReadPositionChangedEvent, readDirectMessageTypingEvent,
} from '../../../../packages/contracts/direct-messages.js';
import type { DirectMessageRealtimeEvent } from './direct-message-events-hub.js';

type Route = 'conversation' | 'account' | 'both';
export type DirectMessageRelay = {
  route: Route;
  conversationId: string;
  recipientId: string;
  event: DirectMessageRealtimeEvent;
};

const CHANNEL = 'watch:direct-message-events:v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BYTES = 4096;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRelay(value: unknown): DirectMessageRelay | null {
  if (!record(value) || Object.keys(value).length !== 4 ||
    (value.route !== 'conversation' && value.route !== 'account' && value.route !== 'both') ||
    typeof value.conversationId !== 'string' || !UUID.test(value.conversationId) ||
    typeof value.recipientId !== 'string' || !UUID.test(value.recipientId) || !record(value.event) ||
    Object.keys(value.event).length !== 2) return null;
  const { type, payload } = value.event;
  let event: DirectMessageRealtimeEvent;
  if (type === 'typing') {
    const parsed = readDirectMessageTypingEvent(payload);
    if (!parsed || value.route !== 'conversation') return null;
    event = { type, payload: parsed };
  } else if (type === 'call-changed') {
    const parsed = readDirectMessageMessagesChangedEvent(payload);
    if (!parsed || parsed.conversationId !== value.conversationId.toLowerCase() || value.route !== 'account') return null;
    event = { type, payload: parsed };
  } else if (type === 'messages-changed') {
    const parsed = readDirectMessageMessagesChangedEvent(payload);
    if (!parsed || parsed.conversationId !== value.conversationId.toLowerCase()) return null;
    event = { type, payload: parsed };
  } else if (type === 'read-position-changed') {
    const parsed = readDirectMessageReadPositionChangedEvent(payload);
    if (!parsed || parsed.conversationId !== value.conversationId.toLowerCase()) return null;
    event = { type, payload: parsed };
  } else if (type === 'message-change') {
    const parsed = readDirectMessageMessageChangeEvent(payload);
    if (!parsed || parsed.conversationId !== value.conversationId.toLowerCase() || value.route !== 'conversation') return null;
    event = { type, payload: parsed };
  } else return null;
  return { route: value.route, conversationId: value.conversationId.toLowerCase(), recipientId: value.recipientId.toLowerCase(), event };
}

function createRelayClient(url: string) {
  const parsed = new URL(url);
  if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname || parsed.search || parsed.hash) {
    throw new Error('Invalid Redis configuration.');
  }
  const client = createClient({ url, disableOfflineQueue: true, commandsQueueMaxLength: 256,
    socket: { connectTimeout: 2_000, reconnectStrategy: false } });
  client.on('error', () => undefined);
  return client;
}

type RelayClient = ReturnType<typeof createRelayClient>;

/** Transient wake-ups only. Local delivery remains available during Redis outages. */
export class RedisDirectMessageEvents {
  private readonly instance = randomUUID();
  private readonly logger = new Logger(RedisDirectMessageEvents.name);
  private publisher?: RelayClient;
  private subscriber?: RelayClient;
  private timer?: ReturnType<typeof setInterval>;
  private refreshing = false;
  private closed = false;
  private subscribed = false;
  private pending = 0;
  private lastWarning = 0;

  constructor(private readonly url: string, private readonly receive: (relay: DirectMessageRelay) => void) {}

  start() {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), 5_000);
    this.timer.unref();
  }

  private warn() {
    if (Date.now() - this.lastWarning < 60_000) return;
    this.lastWarning = Date.now();
    this.logger.warn('Direct-message Redis relay unavailable. Remote wake-ups may be missed.');
  }

  private async bounded<T>(operation: Promise<T>, client: RelayClient): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Redis relay timed out.'));
        try { if (client.isOpen) client.destroy(); } catch { /* Already closed. */ }
      }, 3_000);
      timer.unref();
    });
    try { return await Promise.race([operation, deadline]); }
    finally { if (timer) clearTimeout(timer); }
  }

  private async refresh() {
    if (this.closed || this.refreshing) return;
    this.refreshing = true;
    try {
      if (!this.publisher?.isReady) {
        if (this.publisher?.isOpen) this.publisher.destroy();
        const client = createRelayClient(this.url);
        this.publisher = client;
        await this.bounded(client.connect(), client);
      }
      if (this.closed) return;
      if (!this.subscriber?.isReady || !this.subscribed) {
        if (this.subscriber?.isOpen) this.subscriber.destroy();
        this.subscribed = false;
        const client = createRelayClient(this.url);
        this.subscriber = client;
        await this.bounded(client.connect(), client);
        if (this.closed) { if (client.isOpen) client.destroy(); return; }
        await this.bounded(client.subscribe(CHANNEL, (message) => this.accept(message)), client);
        this.subscribed = true;
      }
    } catch {
      if (!this.closed) this.warn();
    } finally { this.refreshing = false; }
  }

  private accept(message: string) {
    if (Buffer.byteLength(message, 'utf8') > MAX_BYTES) return;
    try {
      const envelope: unknown = JSON.parse(message);
      if (!record(envelope) || Object.keys(envelope).length !== 3 ||
        typeof envelope.instance !== 'string' || !UUID.test(envelope.instance) || envelope.instance === this.instance ||
        typeof envelope.sentAt !== 'number' || !Number.isSafeInteger(envelope.sentAt)) return;
      const relay = readRelay(envelope.relay);
      if (relay?.event.type === 'typing' && Math.abs(Date.now() - envelope.sentAt) >= 15_000) return;
      if (relay) this.receive(relay);
    } catch { /* Ignore malformed transient messages. */ }
  }

  publish(relay: DirectMessageRelay) {
    const client = this.publisher;
    if (this.closed || !client?.isReady || this.pending >= 128) { if (!this.closed) this.warn(); return; }
    const message = JSON.stringify({ instance: this.instance, sentAt: Date.now(), relay });
    if (Buffer.byteLength(message, 'utf8') > MAX_BYTES) return;
    this.pending++;
    const publish = Promise.resolve().then(() => client.publish(CHANNEL, message));
    void this.bounded(publish, client).catch(() => this.warn()).finally(() => { this.pending--; });
  }

  close() {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    if (this.publisher?.isOpen) this.publisher.destroy();
    if (this.subscriber?.isOpen) this.subscriber.destroy();
  }
}
