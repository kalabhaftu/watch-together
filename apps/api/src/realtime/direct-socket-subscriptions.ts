import {
  readDirectRealtimeEvent, readDirectRealtimeSubscription,
  type DirectRealtimeClosed, type DirectRealtimeEvent, type DirectRealtimeCloseReason,
} from '../../../../packages/contracts/direct-realtime.js';
import { DirectMessageConversationAccessService } from '../social/direct-message-conversation-access.service.js';
import { DirectMessageEventsHub, type DirectMessageRealtimeEvent } from '../social/direct-message-events-hub.js';
import { socketFailure } from './socket-failure.js';

const MAX_DIRECT_SUBSCRIPTIONS = 3;
const MAX_PENDING_EVENTS = 50;

class DirectSocketSubscription {
  private release?: () => void;
  private closed = false;
  private ready = false;
  private readonly pending: DirectRealtimeEvent[] = [];

  constructor(
    private readonly conversationId: string | undefined,
    private readonly userId: string,
    private readonly hub: DirectMessageEventsHub,
    private readonly access: DirectMessageConversationAccessService,
    private readonly verifySession: () => Promise<void>,
    private readonly emit: (event: DirectRealtimeEvent) => void,
    private readonly onClose: (reason: DirectRealtimeCloseReason) => void,
  ) {}

  async start(): Promise<boolean> {
    try {
      await this.verifySession();
      if (this.closed) return false;
      if (this.conversationId) {
        await this.access.authorize(this.conversationId, this.userId);
        if (this.closed) return false;
      }
      const release = this.conversationId
        ? this.hub.subscribe(this.conversationId, this.userId, (event) => this.receive(event))
        : this.hub.subscribeAccount(this.userId, (event) => this.receive(event));
      if (!release) {
        this.close('unavailable');
        return false;
      }
      this.release = release;
      // Match the SSE subscribe-before-recheck sequence to avoid losing updates during authorization.
      if (this.conversationId) await this.access.authorize(this.conversationId, this.userId);
      await this.verifySession();
      if (this.closed) return false;
      this.ready = true;
      for (const event of this.pending) this.emit(event);
      this.pending.length = 0;
      return true;
    } catch (error) {
      this.close(socketFailure(error));
      return false;
    }
  }

  async revalidate(): Promise<void> {
    if (this.closed || !this.conversationId) return;
    try { await this.access.authorize(this.conversationId, this.userId); }
    catch (error) { this.close(socketFailure(error)); }
  }

  close(reason?: DirectRealtimeCloseReason): void {
    if (this.closed) return;
    this.closed = true;
    this.release?.();
    this.release = undefined;
    this.pending.length = 0;
    if (reason) this.onClose(reason);
  }

  private receive(event: DirectMessageRealtimeEvent): void {
    if (this.closed) return;
    const conversationId = this.conversationId ?? ('conversationId' in event.payload ? event.payload.conversationId : undefined);
    const parsed = readDirectRealtimeEvent({ conversationId, event: event.type, data: event.payload });
    if (!parsed) return;
    if (this.ready) this.emit(parsed);
    else if (this.pending.length < MAX_PENDING_EVENTS) this.pending.push(parsed);
    else this.close('unavailable');
  }
}

/** Owns the account subscription and bounded conversation subscriptions for one socket. */
export class DirectSocketSubscriptions {
  private readonly subscriptions = new Map<string, DirectSocketSubscription>();

  constructor(
    private readonly userId: string,
    private readonly hub: DirectMessageEventsHub,
    private readonly access: DirectMessageConversationAccessService,
    private readonly verifySession: () => Promise<void>,
    private readonly emit: (event: DirectRealtimeEvent) => void,
    private readonly onClose: (event: DirectRealtimeClosed) => void,
  ) {}

  async subscribe(input: unknown): Promise<boolean> {
    const parsed = readDirectRealtimeSubscription(input);
    if (!parsed) return false;
    const key = parsed.conversationId ?? '';
    if (this.subscriptions.has(key) || this.subscriptions.size >= MAX_DIRECT_SUBSCRIPTIONS) return false;
    const subscription = new DirectSocketSubscription(
      parsed.conversationId, this.userId, this.hub, this.access, this.verifySession, this.emit,
      (reason) => {
        this.subscriptions.delete(key);
        this.onClose({ ...parsed, reason });
      },
    );
    this.subscriptions.set(key, subscription);
    return await subscription.start() && this.subscriptions.get(key) === subscription;
  }

  unsubscribe(input: unknown): void {
    const parsed = readDirectRealtimeSubscription(input);
    if (!parsed) return;
    const key = parsed.conversationId ?? '';
    this.subscriptions.get(key)?.close();
    this.subscriptions.delete(key);
  }

  async revalidate(): Promise<void> {
    await Promise.all([...this.subscriptions.values()].map((subscription) => subscription.revalidate()));
  }

  close(reason?: DirectRealtimeCloseReason): void {
    for (const subscription of [...this.subscriptions.values()]) subscription.close(reason);
    this.subscriptions.clear();
  }
}
