import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import type { RoomTypingEvent } from '../../../../packages/contracts/room-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, userBlocks } from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';

const TYPING_UPDATES_PER_USER_PER_MINUTE = 60;

@Injectable()
export class RoomTypingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async setTyping(roomId: string, userId: string, isTyping: boolean): Promise<void> {
    const [sender] = await this.database.db
      .select({
        userId: profiles.userId,
        username: profiles.username,
        displayName: profiles.displayName,
        showPresenceToFriends: profiles.showPresenceToFriends,
      })
      .from(roomMembers)
      .innerJoin(profiles, eq(profiles.userId, roomMembers.userId))
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!sender) throw new NotFoundException('Room not found.');

    await this.rateLimiter.consumeShared('room-chat-typing', userId, TYPING_UPDATES_PER_USER_PER_MINUTE, 60_000);
    if (!sender.showPresenceToFriends) return;

    const blocks = await this.database.db
      .select({ blockerId: userBlocks.blockerId, blockedId: userBlocks.blockedId })
      .from(userBlocks)
      .where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)));
    const excludedUserIds = new Set<string>([userId]);
    for (const block of blocks) {
      excludedUserIds.add(block.blockerId === userId ? block.blockedId : block.blockerId);
    }

    const event: RoomTypingEvent = {
      userId: sender.userId,
      username: sender.username,
      displayName: sender.displayName,
      isTyping,
    };
    this.events.publishTyping(roomId, event, excludedUserIds);
  }
}
