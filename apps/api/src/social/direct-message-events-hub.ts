import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { RedisDirectMessageEvents, type DirectMessageRelay } from './direct-message-redis-events.js';
import type {
  DirectMessageMessageChangeEvent,
  DirectMessageMessagesChangedEvent,
  DirectMessageReadPositionChangedEvent,
  DirectMessageTypingEvent,
} from '../../../../packages/contracts/direct-messages.js';

export type DirectMessageRealtimeEvent =
  | { type: 'typing'; payload: DirectMessageTypingEvent }
  | { type: 'call-changed'; payload: { conversationId: string } }
  | { type: 'messages-changed'; payload: DirectMessageMessagesChangedEvent }
  | { type: 'read-position-changed'; payload: DirectMessageReadPositionChangedEvent }
  | { type: 'message-change'; payload: DirectMessageMessageChangeEvent };

type Subscriber = {
  userId: string;
  listener(event: DirectMessageRealtimeEvent): void;
};

type DirectMessageAccountEvent = Extract<DirectMessageRealtimeEvent, { type: 'messages-changed' | 'read-position-changed' | 'call-changed' }>;

type AccountSubscriber = {
  userId: string;
  listener(event: DirectMessageAccountEvent): void;
};

const MAX_TOTAL_SUBSCRIBERS = 500;
const MAX_SUBSCRIBERS_PER_CONVERSATION = 20;
const MAX_SUBSCRIBERS_PER_USER = 10;

/** Process-local wake-ups only; this hub stores no message content or history. */
@Injectable()
export class DirectMessageEventsHub implements OnModuleInit, OnModuleDestroy {
  private readonly subscribersByConversation = new Map<string, Set<Subscriber>>();
  private readonly subscribersByUser = new Map<string, number>();
  private readonly accountSubscribersByUser = new Map<string, Set<AccountSubscriber>>();
  private totalSubscribers = 0;
  private readonly relay: RedisDirectMessageEvents | undefined;
  private readonly remoteWork = new Map<string, { tail: Promise<void>; count: number }>();

  constructor(private readonly access: DirectMessageConversationAccessService) {
    const url = process.env.REDIS_URL?.trim();
    this.relay = url ? new RedisDirectMessageEvents(url, (event) => this.receiveRemote(event)) : undefined;
  }

  onModuleInit() { this.relay?.start(); }
  onModuleDestroy() { this.relay?.close(); }

  subscribe(
    conversationId: string,
    userId: string,
    listener: (event: DirectMessageRealtimeEvent) => void,
  ): (() => void) | null {
    const conversationSubscribers = this.subscribersByConversation.get(conversationId);
    if (
      this.totalSubscribers >= MAX_TOTAL_SUBSCRIBERS ||
      (conversationSubscribers?.size ?? 0) >= MAX_SUBSCRIBERS_PER_CONVERSATION ||
      (this.subscribersByUser.get(userId) ?? 0) >= MAX_SUBSCRIBERS_PER_USER
    ) {
      return null;
    }

    const subscriber: Subscriber = { userId, listener };
    const subscribers = conversationSubscribers ?? new Set<Subscriber>();
    subscribers.add(subscriber);
    this.subscribersByConversation.set(conversationId, subscribers);
    this.subscribersByUser.set(userId, (this.subscribersByUser.get(userId) ?? 0) + 1);
    this.totalSubscribers += 1;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      subscribers.delete(subscriber);
      if (subscribers.size === 0) this.subscribersByConversation.delete(conversationId);
      const userCount = (this.subscribersByUser.get(userId) ?? 1) - 1;
      if (userCount === 0) this.subscribersByUser.delete(userId);
      else this.subscribersByUser.set(userId, userCount);
      this.totalSubscribers -= 1;
    };
  }

  subscribeAccount(
    userId: string,
    listener: (event: DirectMessageAccountEvent) => void,
  ): (() => void) | null {
    const accountSubscribers = this.accountSubscribersByUser.get(userId);
    if (
      this.totalSubscribers >= MAX_TOTAL_SUBSCRIBERS ||
      (this.subscribersByUser.get(userId) ?? 0) >= MAX_SUBSCRIBERS_PER_USER
    ) {
      return null;
    }

    const subscriber: AccountSubscriber = { userId, listener };
    const subscribers = accountSubscribers ?? new Set<AccountSubscriber>();
    subscribers.add(subscriber);
    this.accountSubscribersByUser.set(userId, subscribers);
    this.subscribersByUser.set(userId, (this.subscribersByUser.get(userId) ?? 0) + 1);
    this.totalSubscribers += 1;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      subscribers.delete(subscriber);
      if (subscribers.size === 0) this.accountSubscribersByUser.delete(userId);
      const userCount = (this.subscribersByUser.get(userId) ?? 1) - 1;
      if (userCount === 0) this.subscribersByUser.delete(userId);
      else this.subscribersByUser.set(userId, userCount);
      this.totalSubscribers -= 1;
    };
  }

  publish(conversationId: string, recipientId: string, event: DirectMessageRealtimeEvent): void {
    this.emit({ route: event.type === 'messages-changed' ? 'both' : 'conversation', conversationId, recipientId, event });
  }

  publishConversation(conversationId: string, recipientId: string, event: DirectMessageRealtimeEvent): void {
    this.emit({ route: 'conversation', conversationId, recipientId, event });
  }

  publishAccountMessageChanged(recipientId: string, conversationId: string): void {
    this.emit({ route: 'account', conversationId, recipientId,
      event: { type: 'messages-changed', payload: { conversationId } } });
  }

  publishAccountCallChanged(recipientId: string, conversationId: string): void {
    this.emit({ route: 'account', conversationId, recipientId,
      event: { type: 'call-changed', payload: { conversationId } } });
  }

  publishReadPositionChanged(conversationId: string, recipientId: string): void {
    this.emit({ route: 'both', conversationId, recipientId,
      event: { type: 'read-position-changed', payload: { conversationId } } });
  }

  private emit(relay: DirectMessageRelay) {
    this.deliver(relay);
    this.relay?.publish(relay);
  }

  private receiveRemote(relay: DirectMessageRelay) {
    const { route, conversationId, recipientId } = relay;
    const hasConversation = route !== 'account' && [...(this.subscribersByConversation.get(conversationId) ?? [])]
      .some((subscriber) => subscriber.userId === recipientId);
    const hasAccount = route !== 'conversation' && this.accountSubscribersByUser.has(recipientId);
    if (!hasConversation && !hasAccount) return;
    const key = `${recipientId}:${conversationId}`;
    const work = this.remoteWork.get(key) ?? { tail: Promise.resolve(), count: 0 };
    if (work.count >= 32) return; // Authorized polling recovers dropped wake-ups.
    work.count++;
    this.remoteWork.set(key, work);
    work.tail = work.tail.then(async () => {
      let current = relay;
      if (relay.event.type === 'typing') {
        const { peerId, sender } = await this.access.authorizeTyping(conversationId, relay.event.payload.userId);
        if (peerId !== recipientId || !sender.showPresenceToFriends) return;
        current = { ...relay, event: { type: 'typing', payload: {
          userId: sender.userId, username: sender.username, displayName: sender.displayName,
          isTyping: relay.event.payload.isTyping,
        } } };
      } else {
        await this.access.authorize(conversationId, recipientId);
      }
      this.deliver(current);
    }).catch(() => { /* Access changed or storage is unavailable. */ }).finally(() => {
      work.count--;
      if (!work.count) this.remoteWork.delete(key);
    });
  }

  private deliver({ route, conversationId, recipientId, event }: DirectMessageRelay) {
    if (route !== 'account') {
      const subscribers = this.subscribersByConversation.get(conversationId);
      for (const subscriber of subscribers ?? []) if (subscriber.userId === recipientId) subscriber.listener(event);
    }
    if (route !== 'conversation' && (event.type === 'messages-changed' || event.type === 'read-position-changed' || event.type === 'call-changed')) {
      for (const subscriber of this.accountSubscribersByUser.get(recipientId) ?? []) subscriber.listener(event);
    }
  }
}
