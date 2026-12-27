import { Injectable, NotFoundException } from '@nestjs/common';
import type { DirectMessageTypingEvent } from '../../../../packages/contracts/direct-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';

const TYPING_UPDATES_PER_USER_PER_MINUTE = 60;

@Injectable()
export class DirectMessageTypingService {
  constructor(
    private readonly access: DirectMessageConversationAccessService,
    private readonly events: DirectMessageEventsHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async setTyping(conversationId: string, userId: string, isTyping: boolean): Promise<void> {
    const { peerId, sender } = await this.access.authorizeTyping(conversationId, userId);
    await this.rateLimiter.consumeShared('direct-message-typing', userId, TYPING_UPDATES_PER_USER_PER_MINUTE, 60_000);
    if (!sender.showPresenceToFriends) return;

    const event: DirectMessageTypingEvent = {
      userId: sender.userId,
      username: sender.username,
      displayName: sender.displayName,
      isTyping,
    };
    this.events.publish(conversationId, peerId, { type: 'typing', payload: event });
  }
}
