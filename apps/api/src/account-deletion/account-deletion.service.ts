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
import type { PlaybackSnapshot } from '../rooms/playback-contracts.js';
import { RoomLiveKitParticipantService } from '../rooms/room-livekit-participant.service.js';
import { LocalMediaStorageService } from '../media-library/local-media-storage.service.js';
import { SocialAccountDeletionService } from '../social/account-deletion-social-cleanup.service.js';
import { AccountDeletionIdentityService } from './account-deletion-identity.service.js';
import { AccountDeletionNotificationDataService } from './account-deletion-notification-data.service.js';
import { AccountDeletionPersonalDataService } from './account-deletion-personal-data.service.js';
import { MessageAttachmentAccountDeletionService } from '../message-attachments/message-attachment-account-deletion.service.js';
import { SharedBrowserLifecycleService } from '../shared-browser/shared-browser.lifecycle.service.js';
import type { AccountDeletionTransaction } from './account-deletion.types.js';

const INVALID_CREDENTIALS = 'The current password is incorrect.';

class MembershipChangedDuringDeletion extends Error {}

type LockedAccount = {
  passwordHash: string | null;
  emailVerifiedAt: Date | null;
  isGuest: boolean;
  deletedAt: Date | null;
  createdAt: Date;
};

type RemovalAuthorization = (
  account: LockedAccount,
  tx: AccountDeletionTransaction,
) => Promise<boolean>;

type AccountDeletionCommit = {
  roomIds: string[];
  deletedRoomIds: string[];
  deletedRoomSharedBrowserSessions: Array<{ id: string; supervisorSessionId: string | null }>;
  sharedBrowserRoomIds: string[];
  unattachedMessageAttachmentIds: string[];
  playbackRevocations: Array<{ roomId: string; sessionId: string }>;
  playbackSnapshots: Array<{ roomId: string; snapshot: PlaybackSnapshot }>;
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
    private readonly sharedBrowser: SharedBrowserLifecycleService,
  ) {}

  async deleteAccount(
    userId: string,
    sessionToken: string,
    currentPassword: string,
    clientAddress: string,
  ): Promise<void> {
    return this.removeAccount(userId, sessionToken, clientAddress, { currentPassword });
  }

  async clearGuestAccount(userId: string, sessionToken: string, clientAddress: string): Promise<void> {
    return this.removeAccount(userId, sessionToken, clientAddress, null);
  }

  async expireGuestAccount(userId: string, expiredBefore: Date): Promise<boolean> {
    const deletion = await this.executeRemoval(userId, async (account) => (
      account.deletedAt === null &&
      account.isGuest &&
      account.createdAt.getTime() <= expiredBefore.getTime()
    ), 'handoff');
    if (!deletion) return false;
    await this.completeRemoval(userId, deletion);
    return true;
  }

  private async removeAccount(
    userId: string,
    sessionToken: string,
    clientAddress: string,
    credentials: { currentPassword: string } | null,
  ): Promise<void> {
    await this.rateLimiter.consumeShared('delete-account-ip', clientAddress, 10, 15 * 60 * 1_000);
    await this.rateLimiter.consumeShared('delete-account-user', userId, 5, 60 * 60 * 1_000);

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
        eq(users.isGuest, credentials === null),
        eq(sessions.tokenHash, tokenHash),
        isNull(users.deletedAt),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ))
      .limit(1);
    if (!account) throw new UnauthorizedException('Authentication required.');

    if (credentials) {
      if (!account.passwordHash) throw new UnauthorizedException(INVALID_CREDENTIALS);
      try {
        if (!await verifyPassword(credentials.currentPassword, account.passwordHash)) {
          throw new UnauthorizedException(INVALID_CREDENTIALS);
        }
      } catch (error) {
        if (error instanceof ScryptCapacityError) {
          throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
        }
        throw error;
      }
    }

    const deletion = await this.executeRemoval(userId, async (lockedAccount, tx) => {
      if (
        lockedAccount.deletedAt ||
        lockedAccount.isGuest !== (credentials === null) ||
        (!lockedAccount.isGuest && !lockedAccount.emailVerifiedAt) ||
        lockedAccount.passwordHash !== account.passwordHash
      ) {
        throw new UnauthorizedException('Authentication required.');
      }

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
      return true;
    });
    if (!deletion) throw new UnauthorizedException('Authentication required.');
    await this.completeRemoval(userId, deletion);
  }

  private async executeRemoval(
    userId: string,
    authorize: RemovalAuthorization,
    ownership: 'require-transfer' | 'handoff' = 'require-transfer',
  ): Promise<AccountDeletionCommit | null> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.removeAccountInTransaction(userId, authorize, ownership);
      } catch (error) {
        if (!(error instanceof MembershipChangedDuringDeletion)) throw error;
        if (attempt === 2) throw roomMembershipChangedConflict();
      }
    }
    throw roomMembershipChangedConflict();
  }

  private async removeAccountInTransaction(
    userId: string,
    authorize: RemovalAuthorization,
    ownership: 'require-transfer' | 'handoff',
  ): Promise<AccountDeletionCommit | null> {
    return this.database.db.transaction(async (tx) => {
      // Room joins/transfers take room locks before account locks. Keep that order here
      // and include non-member invitation/link rooms in the room service preflight.
      const memberRoomIds = await this.roomCleanup.lockMemberRooms(userId, tx);
      const [lockedAccount] = await tx
        .select({
          passwordHash: users.passwordHash,
          emailVerifiedAt: users.emailVerifiedAt,
          isGuest: users.isGuest,
          deletedAt: users.deletedAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!lockedAccount || !await authorize(lockedAccount, tx)) return null;

      // A join that began before our account lock may have committed after the
      // room preflight. Roll back and retry so we never lock a new room after the
      // account row (which would invert the room then account lock order).
      const currentMemberRoomIds = await this.roomCleanup.currentMemberRoomIds(userId, tx);
      if (!sameIds(memberRoomIds, currentMemberRoomIds)) throw new MembershipChangedDuringDeletion();
      // A newly created or transferred room must be locked in the preflight too.
      // Owners are members; retry if the ownership invariant changed while locking.
      const ownedRoomIds = await this.roomCleanup.currentOwnedRoomIds(userId, tx);
      const lockedMemberRooms = new Set(memberRoomIds);
      if (ownedRoomIds.some((roomId) => !lockedMemberRooms.has(roomId))) throw new MembershipChangedDuringDeletion();

      const now = new Date();
      const ownedRoomPlan = await this.roomCleanup.prepareOwnedRoomsForDeletion(userId, tx, now, ownership);
      const deletedRooms = new Set(ownedRoomPlan.deletedRoomIds);
      const retainedRooms = memberRoomIds.filter((roomId) => !deletedRooms.has(roomId));
      const roomCleanup = await this.roomCleanup.removeAccountFromRooms(userId, retainedRooms, tx);
      await this.socialCleanup.removeAccountData(userId, tx);
      await this.personalData.clear(tx, userId);
      await this.notificationData.clear(tx, userId);
      const unattachedMessageAttachmentIds = await this.messageAttachmentCleanup.removeUnattachedRecords(tx, userId);
      await this.identity.anonymize(tx, userId, now, lockedAccount.isGuest);
      return {
        roomIds: memberRoomIds,
        deletedRoomIds: ownedRoomPlan.deletedRoomIds,
        deletedRoomSharedBrowserSessions: ownedRoomPlan.deletedRoomSharedBrowserSessions,
        sharedBrowserRoomIds: roomCleanup.sharedBrowserRoomIds,
        unattachedMessageAttachmentIds,
        playbackRevocations: ownedRoomPlan.playbackRevocations,
        playbackSnapshots: ownedRoomPlan.playbackSnapshots,
      };
    });
  }

  private async completeRemoval(userId: string, deletion: AccountDeletionCommit): Promise<void> {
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
    const deletedRooms = new Set(deletion.deletedRoomIds);
    for (const roomId of deletion.roomIds) {
      if (!deletedRooms.has(roomId)) this.roomEvents.publishMembers(roomId);
      this.roomEvents.revokeUser(roomId, userId);
    }
    for (const roomId of deletion.deletedRoomIds) this.roomEvents.revokeRoom(roomId);
    for (const { roomId, snapshot } of deletion.playbackSnapshots) {
      this.roomEvents.publishSnapshot(roomId, snapshot, new Date());
    }
    for (const { roomId, sessionId } of deletion.playbackRevocations) {
      try {
        await this.liveKitParticipants.revokePlaybackPublisher(roomId, userId, sessionId);
      } catch {
        this.logger.warn('Playback publisher revocation failed after account deletion.');
      }
    }
    const disconnectResults = await Promise.allSettled([
      ...deletion.roomIds
        .filter((roomId) => !deletedRooms.has(roomId))
        .map((roomId) => this.liveKitParticipants.disconnectMember(roomId, userId)),
      ...deletion.deletedRoomIds.map((roomId) => this.liveKitParticipants.deleteRoom(roomId)),
    ]);
    if (disconnectResults.some((result) => result.status === 'rejected')) {
      this.logger.warn('Live media cleanup failed after account deletion; remaining participant tokens expire within five minutes.');
    }

    const sharedBrowserResults = await Promise.allSettled([
      ...deletion.sharedBrowserRoomIds.map((roomId) => this.sharedBrowser.synchronizeAfterRoomMutation(roomId)),
      this.sharedBrowser.stopSessionsForDeletedRooms(deletion.deletedRoomSharedBrowserSessions),
    ]);
    if (sharedBrowserResults.some((result) => result.status === 'rejected')) {
      this.logger.warn('Shared browser cleanup failed after account deletion; room grants remain revoked.');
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
