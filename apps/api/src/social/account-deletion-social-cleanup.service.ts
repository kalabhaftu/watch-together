import { Injectable } from '@nestjs/common';
import { and, eq, inArray, or } from 'drizzle-orm';
import type { AccountDeletionTransaction } from '../account-deletion/account-deletion.types.js';
import { directMessageReactions, directMessageReadPositions, friendRequests, recentParticipants, roomPresenceSessions, userNotifications, userPresence } from '../database/schema.js';

@Injectable()
export class SocialAccountDeletionService {
  async removeAccountData(userId: string, tx: AccountDeletionTransaction): Promise<void> {
    await tx.delete(recentParticipants).where(or(
      eq(recentParticipants.userId, userId), eq(recentParticipants.participantId, userId),
    ));
    // The caller already holds the account row for update. Reaction writes acquire
    // shared account locks first, so no new reactions can race this cleanup.
    await tx.delete(directMessageReactions).where(eq(directMessageReactions.userId, userId));
    const removedRequests = await tx
      .delete(friendRequests)
      .where(or(eq(friendRequests.requesterId, userId), eq(friendRequests.recipientId, userId)))
      .returning({ id: friendRequests.id });

    if (removedRequests.length > 0) {
      await tx
        .delete(userNotifications)
        .where(
          and(
            eq(userNotifications.kind, 'friend_request'),
            inArray(userNotifications.resourceId, removedRequests.map(({ id }) => id)),
          ),
        );
    }

    await tx
      .delete(directMessageReadPositions)
      .where(eq(directMessageReadPositions.userId, userId));

    await tx
      .delete(roomPresenceSessions)
      .where(eq(roomPresenceSessions.userId, userId));

    await tx
      .delete(userPresence)
      .where(eq(userPresence.userId, userId));
  }
}
