import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { AccountDeletionConflict } from '../../../../packages/contracts/account-deletion.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { hashOpaqueToken, ScryptCapacityError, verifyPassword } from '../auth/crypto.js';
import { DatabaseService } from '../database/database.service.js';
import { sessions, users } from '../database/schema.js';
import { RoomEventHub } from '../rooms/room-event-hub.js';
import { RoomAccountDeletionService } from '../rooms/account-deletion-room-cleanup.service.js';
import { RoomLiveKitParticipantService } from '../rooms/room-livekit-participant.service.js';
import { LocalMediaStorageService } from '../media-library/local-media-storage.service.js';
import { SocialAccountDeletionService } from '../social/account-deletion-social-cleanup.service.js';
import { AccountDeletionIdentityService } from './account-deletion-identity.service.js';
import { AccountDeletionNotificationDataService } from './account-deletion-notification-data.service.js';
import { AccountDeletionPersonalDataService } from './account-deletion-personal-data.service.js';
import { MessageAttachmentAccountDeletionService } from '../message-attachments/message-attachment-account-deletion.service.js';

const INVALID_CREDENTIALS = 'The current password is incorrect.';

class MembershipChangedDuringDeletion extends Error {}

type AccountDeletionCommit = {
  roomIds: string[];
  unattachedMessageAttachmentIds: string[];
};

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly roomCleanup: RoomAccountDeletionService,
    private readonly socialCleanup: SocialAccountDeletionService,
    private readonly identity: AccountDeletionIdentityService,
    private readonly personalData: AccountDeletionPersonalDataService,
    private readonly notificationData: AccountDeletionNotificationDataService,
    private readonly messageAttachmentCleanup: MessageAttachmentAccountDeletionService,
    private readonly roomEvents: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
    private readonly mediaStorage: LocalMediaStorageService,
  ) {}

  async deleteAccount(
    userId: string,
    sessionToken: string,
    currentPassword: string,
    clientAddress: string,
  ): Promise<void> {
    this.rateLimiter.consume('delete-account-ip', clientAddress, 10, 15 * 60 * 1_000);
    this.rateLimiter.consume('delete-account-user', userId, 5, 60 * 60 * 1_000);

    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(sessionToken);
    } catch {
      throw new UnauthorizedException('Authentication required.');
    }

    const [account] = await this.database.db
        .select({ passwordHash: users.passwordHash })
      .from(users)
      .innerJoin(sessions, eq(sessions.userId, users.id))
      .where(and(
        eq(users.id, userId),
        eq(sessions.tokenHash, tokenHash),
        isNull(users.deletedAt),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ))
      .limit(1);
    if (!account) throw new UnauthorizedException('Authentication required.');

    let passwordMatches: boolean;
    try {
      passwordMatches = await verifyPassword(currentPassword, account.passwordHash);
    } catch (error) {
      if (error instanceof ScryptCapacityError) {
        throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
      }
      throw error;
    }
    if (!passwordMatches) throw new UnauthorizedException(INVALID_CREDENTIALS);

    let deletion: AccountDeletionCommit | null = null;
    for (let attempt = 0; attempt < 3 && deletion === null; attempt += 1) {
      try {
        deletion = await this.database.db.transaction(async (tx) => {
          // Room joins/transfers take room locks before account locks. Keep that order here
          // and include non-member invitation/link rooms in the room service preflight.
          const memberRoomIds = await this.roomCleanup.lockMemberRooms(userId, tx);
          const [lockedAccount] = await tx
            .select({
              passwordHash: users.passwordHash,
              emailVerifiedAt: users.emailVerifiedAt,
              deletedAt: users.deletedAt,
            })
            .from(users)
            .where(eq(users.id, userId))
            .for('update')
            .limit(1);
          if (
            !lockedAccount ||
            lockedAccount.deletedAt ||
            !lockedAccount.emailVerifiedAt ||
            lockedAccount.passwordHash !== account.passwordHash
          ) {
            throw new UnauthorizedException('Authentication required.');
          }

          // A join that began before our account lock may have committed after the
          // room preflight. Roll back and retry so we never lock a new room after the
          // account row (which would invert the room → account lock order).
          const currentMemberRoomIds = await this.roomCleanup.currentMemberRoomIds(userId, tx);
          if (!sameIds(memberRoomIds, currentMemberRoomIds)) throw new MembershipChangedDuringDeletion();

          const [activeSession] = await tx
            .select({ id: sessions.id })
            .from(sessions)
            .where(and(
              eq(sessions.userId, userId),
              eq(sessions.tokenHash, tokenHash),
              isNull(sessions.revokedAt),
              gt(sessions.expiresAt, new Date()),
            ))
            .for('update')
            .limit(1);
          if (!activeSession) throw new UnauthorizedException('Authentication required.');

          const ownedRoomIds = await this.roomCleanup.ownedRoomIds(userId, tx);
          if (ownedRoomIds.length > 0) {
            const conflict: AccountDeletionConflict = {
              code: 'ROOMS_REQUIRE_TRANSFER',
              message: 'Transfer ownership of every room before deleting this account.',
              roomCount: ownedRoomIds.length,
            };
            throw new ConflictException(conflict);
          }

          await this.roomCleanup.removeAccountFromRooms(userId, memberRoomIds, tx);
          await this.socialCleanup.removeAccountData(userId, tx);
          await this.personalData.clear(tx, userId);
          await this.notificationData.clear(tx, userId);
          const unattachedMessageAttachmentIds = await this.messageAttachmentCleanup.removeUnattachedRecords(tx, userId);
          await this.identity.anonymize(tx, userId, new Date());
          return { roomIds: memberRoomIds, unattachedMessageAttachmentIds };
        });
      } catch (error) {
        if (!(error instanceof MembershipChangedDuringDeletion) || attempt === 2) {
          if (error instanceof MembershipChangedDuringDeletion) {
            throw roomMembershipChangedConflict();
          }
          throw error;
        }
      }
    }
    if (deletion === null) throw roomMembershipChangedConflict();

    const failedMessageAttachmentRemovals = await this.messageAttachmentCleanup.removeUnattachedFiles(
      deletion.unattachedMessageAttachmentIds,
    );
    if (failedMessageAttachmentRemovals > 0) {
      this.logger.warn('Private unattached message attachment cleanup is pending for a deleted account.');
    }

    try {
      await this.mediaStorage.deleteOwnerData(userId);
    } catch {
      // The media-storage reconciler retries cleanup for tombstoned accounts after process restarts.
      this.logger.warn('Private media file cleanup is pending for a deleted account.');
    }

    // The DB commit revokes API authorization. These external provider updates are
    // best effort; LiveKit access tokens expire within five minutes if unreachable.
    for (const roomId of deletion.roomIds) this.roomEvents.revokeUser(roomId, userId);
    const disconnectResults = await Promise.allSettled(
      deletion.roomIds.map((roomId) => this.liveKitParticipants.disconnectMember(roomId, userId)),
    );
    if (disconnectResults.some((result) => result.status === 'rejected')) {
      this.logger.warn('Live media cleanup failed after account deletion; remaining participant tokens expire within five minutes.');
    }
  }
}

function roomMembershipChangedConflict(): ConflictException {
  const conflict: AccountDeletionConflict = {
    code: 'ROOM_MEMBERSHIP_CHANGED',
    message: 'Room membership changed during deletion. Retry after room activity settles.',
  };
  return new ConflictException(conflict);
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}
