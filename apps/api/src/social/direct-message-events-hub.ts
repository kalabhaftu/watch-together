import { Injectable } from '@nestjs/common';
import type {
  DirectMessageMessagesChangedEvent,
  DirectMessageTypingEvent,
} from '../../../../packages/contracts/direct-messages.js';

export type DirectMessageRealtimeEvent =
  | { type: 'typing'; payload: DirectMessageTypingEvent }
  | { type: 'messages-changed'; payload: DirectMessageMessagesChangedEvent };

type Subscriber = {
  userId: string;
  listener(event: DirectMessageRealtimeEvent): void;
};

const MAX_TOTAL_SUBSCRIBERS = 500;
const MAX_SUBSCRIBERS_PER_CONVERSATION = 20;
const MAX_SUBSCRIBERS_PER_USER = 10;

/** Process-local wake-ups only; this hub stores no message content or history. */
@Injectable()
export class DirectMessageEventsHub {
  private readonly subscribersByConversation = new Map<string, Set<Subscriber>>();
  private readonly subscribersByUser = new Map<string, number>();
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

  publish(conversationId: string, recipientId: string, event: DirectMessageRealtimeEvent): void {
    const subscribers = this.subscribersByConversation.get(conversationId);
    if (!subscribers) return;
    for (const subscriber of subscribers) {
      if (subscriber.userId === recipientId) subscriber.listener(event);
    }
  }
}
