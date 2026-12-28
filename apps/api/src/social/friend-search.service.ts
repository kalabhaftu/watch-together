import { Injectable } from '@nestjs/common';
import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { visibleFriendshipPeer } from './friendship-eligibility.js';
import type { FriendSearchResponse } from '../../../../packages/contracts/friends.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, users } from '../database/schema.js';

const SEARCHES_PER_USER_PER_MINUTE = 30;

@Injectable()
export class FriendSearchService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async searchByUsername(userId: string, username: string): Promise<FriendSearchResponse> {
    await this.rateLimiter.consumeShared('friend-search', userId, SEARCHES_PER_USER_PER_MINUTE, 60_000);

    const db = this.database.db;
    const [candidate] = await db
      .select({ id: users.id, username: profiles.username, displayName: profiles.displayName })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(
        and(
          eq(profiles.username, username),
          isNotNull(users.emailVerifiedAt),
          eq(profiles.findableByUsername, true),
          visibleFriendshipPeer(db, userId),
          ne(users.id, userId),
          sql`NOT EXISTS (
            SELECT 1 FROM friendships hidden_friend
            WHERE (hidden_friend.user_one_id = ${userId} AND hidden_friend.user_two_id = ${users.id})
               OR (hidden_friend.user_one_id = ${users.id} AND hidden_friend.user_two_id = ${userId})
          )`,
          sql`NOT EXISTS (
            SELECT 1 FROM friend_requests hidden_request
            WHERE (hidden_request.requester_id = ${userId} AND hidden_request.recipient_id = ${users.id})
               OR (hidden_request.requester_id = ${users.id} AND hidden_request.recipient_id = ${userId})
          )`,
          sql`NOT EXISTS (
            SELECT 1 FROM user_blocks hidden_block
            WHERE (hidden_block.blocker_id = ${userId} AND hidden_block.blocked_id = ${users.id})
               OR (hidden_block.blocker_id = ${users.id} AND hidden_block.blocked_id = ${userId})
          )`,
        ),
      )
      .limit(1);

    return { users: candidate ? [candidate] : [] };
  }
}
