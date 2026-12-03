import { Injectable } from '@nestjs/common';
import type {
  DirectMessageMessageChangeEvent,
  DirectMessageMessagesChangedEvent,
  DirectMessageReadPositionChangedEvent,
  DirectMessageTypingEvent,
} from '../../../../packages/contracts/direct-messages.js';

export type DirectMessageRealtimeEvent =
  | { type: 'typing'; payload: DirectMessageTypingEvent }
  | { type: 'messages-changed'; payload: DirectMessageMessagesChangedEvent }
  | { type: 'read-position-changed'; payload: DirectMessageReadPositionChangedEvent }
  | { type: 'message-change'; payload: DirectMessageMessageChangeEvent };

type Subscriber = {
  userId: string;
  listener(event: DirectMessageRealtimeEvent): void;
};

type DirectMessageAccountEvent = Extract<DirectMessageRealtimeEvent, { type: 'messages-changed' | 'read-position-changed' }>;

type AccountSubscriber = {
  userId: string;
  listener(event: DirectMessageAccountEvent): void;
};

const MAX_TOTAL_SUBSCRIBERS = 500;
const MAX_SUBSCRIBERS_PER_CONVERSATION = 20;
const MAX_SUBSCRIBERS_PER_USER = 10;

/** Process-local wake-ups only; this hub stores no message content or history. */
@Injectable()
export class DirectMessageEventsHub {
  private readonly subscribersByConversation = new Map<string, Set<Subscriber>>();
  private readonly subscribersByUser = new Map<string, number>();
  private readonly accountSubscribersByUser = new Map<string, Set<AccountSubscriber>>();
  private totalSubscribers = 0;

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
    this.publishConversation(conversationId, recipientId, event);
    if (event.type === 'messages-changed') this.publishAccount(recipientId, event);
  }

  publishConversation(conversationId: string, recipientId: string, event: DirectMessageRealtimeEvent): void {
    const subscribers = this.subscribersByConversation.get(conversationId);
    if (subscribers) {
      for (const subscriber of subscribers) {
        if (subscriber.userId === recipientId) subscriber.listener(event);
      }
    }
  }

  publishAccountMessageChanged(recipientId: string, conversationId: string): void {
    this.publishAccount(recipientId, {
      type: 'messages-changed',
      payload: { conversationId },
    });
  }

  publishReadPositionChanged(conversationId: string, recipientId: string): void {
    const event: DirectMessageAccountEvent = {
      type: 'read-position-changed',
      payload: { conversationId },
    };
    this.publishConversation(conversationId, recipientId, event);
    this.publishAccount(recipientId, event);
  }

  private publishAccount(
    recipientId: string,
    event: DirectMessageAccountEvent,
  ): void {
    const accountSubscribers = this.accountSubscribersByUser.get(recipientId);
    for (const subscriber of accountSubscribers ?? []) subscriber.listener(event);
  }
}
