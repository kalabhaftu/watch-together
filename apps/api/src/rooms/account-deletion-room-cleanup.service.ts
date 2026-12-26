import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull, ne, or } from 'drizzle-orm';
import type { AccountDeletionTransaction } from '../account-deletion/account-deletion.types.js';
import { GUEST_ACCOUNT_LIFETIME_MS } from '../auth/auth.constants.js';
import {
  roomBans,
  roomInvites,
  roomMembers,
  roomMessageReactions,
  roomPlayback,
  rooms,
  roomTargetedInvitations,
  sharedBrowserSessions,
  users,
} from '../database/schema.js';
import { deleteRoomInvitationNotification } from '../notifications/notification-writer.js';
import { readPlayback } from './playback-query.js';
import type { PlaybackSnapshot } from './playback-contracts.js';
import { nextRevision } from './playback-validation.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { removeRoomMemberInTransaction } from './room-member-removal.js';
import { playbackPositionAt } from './playback-position.js';

export type OwnedRoomDeletionPlan = {
  deletedRoomIds: string[];
  deletedRoomSharedBrowserSessions: Array<{ id: string; supervisorSessionId: string | null }>;
  playbackRevocations: Array<{ roomId: string; sessionId: string }>;
  playbackSnapshots: Array<{ roomId: string; snapshot: PlaybackSnapshot }>;
};

@Injectable()
export class RoomAccountDeletionService {
  /** Locks owned, member and invitation-related rooms before the caller locks the account. */
  async lockMemberRooms(userId: string, tx: AccountDeletionTransaction): Promise<string[]> {
    const [memberRows, ownedRows, targetedInvitationRows, reusableInviteRows] = await Promise.all([
      tx
        .select({ roomId: roomMembers.roomId })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId)),
      tx.select({ roomId: rooms.id }).from(rooms).where(eq(rooms.ownerId, userId)),
      tx
        .select({ roomId: roomTargetedInvitations.roomId })
        .from(roomTargetedInvitations)
        .where(or(
          eq(roomTargetedInvitations.inviterId, userId),
          eq(roomTargetedInvitations.inviteeId, userId),
        )),
      tx
        .select({ roomId: roomInvites.roomId })
        .from(roomInvites)
        .where(eq(roomInvites.createdBy, userId)),
    ]);

    const roomsToLock = [...new Set([
      ...memberRows.map((row) => row.roomId),
      ...ownedRows.map((row) => row.roomId),
      ...targetedInvitationRows.map((row) => row.roomId),
      ...reusableInviteRows.map((row) => row.roomId),
    ])].sort();
    if (roomsToLock.length > 0) {
      await tx
        .select({ roomId: rooms.id })
        .from(rooms)
        .where(inArray(rooms.id, roomsToLock))
        .orderBy(asc(rooms.id))
        .for('update', { of: rooms });
    }

    // A targeted invite could have completed acceptance while the room lock was being
    // acquired. Re-read membership after the room locks so the caller removes that join.
    const currentMembers = await tx
      .select({ roomId: roomMembers.roomId })
      .from(roomMembers)
      .where(eq(roomMembers.userId, userId))
      .orderBy(asc(roomMembers.roomId));
    // A join to a different room during preflight has no lock here. Omit it so
    // the post-account-lock comparison in the caller forces a fresh preflight.
    const lockedIds = new Set(roomsToLock);
    return currentMembers.filter((row) => lockedIds.has(row.roomId)).map((row) => row.roomId);
  }

  /** Reads the final membership set after the caller locks the account row. */
  async currentMemberRoomIds(userId: string, tx: AccountDeletionTransaction): Promise<string[]> {
    const rows = await tx
      .select({ roomId: roomMembers.roomId })
      .from(roomMembers)
      .where(eq(roomMembers.userId, userId))
      .orderBy(asc(roomMembers.roomId));

    return rows.map((row) => row.roomId);
  }

  /**
   * Called after the account row is locked. Explicit deletion removes all still-owned rooms.
   * Expiry may hand rooms to their longest-standing eligible member. The caller removes the
   * deleted account's remaining memberships afterward.
   */
  async prepareOwnedRoomsForDeletion(
    userId: string,
    tx: AccountDeletionTransaction,
    now: Date = new Date(),
    ownership: 'delete' | 'handoff' = 'delete',
  ): Promise<OwnedRoomDeletionPlan> {
    const ownedRooms = await tx
      .select({ roomId: rooms.id })
      .from(rooms)
      .where(eq(rooms.ownerId, userId))
      .orderBy(asc(rooms.id));
    const plan: OwnedRoomDeletionPlan = {
      deletedRoomIds: [],
      deletedRoomSharedBrowserSessions: [],
      playbackRevocations: [],
      playbackSnapshots: [],
    };
    const guestCutoff = new Date(now.getTime() - GUEST_ACCOUNT_LIFETIME_MS);

    for (const room of ownedRooms) {
      const candidates = ownership === 'handoff' ? await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .innerJoin(users, eq(users.id, roomMembers.userId))
        .where(and(
          eq(roomMembers.roomId, room.roomId),
          ne(roomMembers.userId, userId),
          isNull(users.deletedAt),
          or(eq(users.isGuest, false), gt(users.createdAt, guestCutoff)),
        ))
        .orderBy(asc(roomMembers.joinedAt), asc(roomMembers.userId)) : [];

      // On automatic expiry, hand shared rooms to the longest-standing remaining member. This may place
      // that member above the normal ownership cap, but preserves a room other people
      // still use instead of deleting it during account deletion.
      const successorId = candidates[0]?.userId ?? null;

      const [playback] = await tx
        .select({
          revision: roomPlayback.revision,
          streamSessionId: roomPlayback.streamSessionId,
          positionMs: roomPlayback.positionMs,
          isPlaying: roomPlayback.isPlaying,
          playbackRate: roomPlayback.playbackRate,
          updatedAt: roomPlayback.updatedAt,
        })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, room.roomId))
        .for('share')
        .limit(1);

      if (!successorId) {
        // The room, its invitations, and any shared-browser session rows cascade
        // away, so capture notifications and supervisor sessions before deleting.
        const invitations = await tx
          .select({ id: roomTargetedInvitations.id, inviteeId: roomTargetedInvitations.inviteeId })
          .from(roomTargetedInvitations)
          .where(eq(roomTargetedInvitations.roomId, room.roomId));
        for (const invitation of invitations) {
          await deleteRoomInvitationNotification(tx, invitation.inviteeId, invitation.id);
        }
        const [browserSession] = await tx
          .select({ id: sharedBrowserSessions.id, supervisorSessionId: sharedBrowserSessions.supervisorSessionId })
          .from(sharedBrowserSessions)
          .where(and(
            eq(sharedBrowserSessions.roomId, room.roomId),
            inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
          ))
          .for('update')
          .limit(1);
        if (browserSession) plan.deletedRoomSharedBrowserSessions.push(browserSession);

        await tx.delete(rooms).where(eq(rooms.id, room.roomId));
        plan.deletedRoomIds.push(room.roomId);
        if (playback?.streamSessionId) {
          plan.playbackRevocations.push({ roomId: room.roomId, sessionId: playback.streamSessionId });
        }
        continue;
      }

      if (playback?.streamSessionId) {
        const playbackUpdatedAt = new Date();
        await tx
          .update(roomPlayback)
          .set({
            streamSessionId: null,
            revision: nextRevision(playback.revision),
            positionMs: playbackPositionAt(playback, playbackUpdatedAt),
            updatedAt: playbackUpdatedAt,
          })
          .where(eq(roomPlayback.roomId, room.roomId));
        const snapshot = await readPlayback(tx, room.roomId);
        if (snapshot) plan.playbackSnapshots.push({ roomId: room.roomId, snapshot });
        plan.playbackRevocations.push({ roomId: room.roomId, sessionId: playback.streamSessionId });
      }

      // Demote first to satisfy the partial unique index on the owner role.
      const [demoted] = await tx
        .update(roomMembers)
        .set({ role: 'member' })
        .where(and(
          eq(roomMembers.roomId, room.roomId),
          eq(roomMembers.userId, userId),
          eq(roomMembers.role, 'owner'),
        ))
        .returning({ userId: roomMembers.userId });
      if (!demoted) throw new Error('Owned room membership changed during account deletion.');
      const [promoted] = await tx
        .update(roomMembers)
        .set({ role: 'owner' })
        .where(and(
          eq(roomMembers.roomId, room.roomId),
          eq(roomMembers.userId, successorId),
          eq(roomMembers.role, 'member'),
        ))
        .returning({ userId: roomMembers.userId });
      if (!promoted) throw new Error('Owned room successor changed during account deletion.');
      await tx
        .update(rooms)
        .set({ ownerId: successorId, updatedAt: new Date() })
        .where(eq(rooms.id, room.roomId));
      await recordRoomActivity(tx, {
        roomId: room.roomId,
        type: 'ownership_transferred',
        actorId: userId,
        subjectId: successorId,
      });
    }

    return plan;
  }

  /** Removes private account associations while retaining authored room history and shared content. */
  async removeAccountFromRooms(
    userId: string,
    roomIds: readonly string[],
    tx: AccountDeletionTransaction,
  ): Promise<{ roomIds: string[]; sharedBrowserRoomIds: string[] }> {
    const sharedBrowserRoomIds: string[] = [];
    for (const roomId of roomIds) {
      const sharedBrowserControllerChanged = await removeRoomMemberInTransaction(tx, {
        roomId,
        actorId: userId,
        memberId: userId,
        activityType: 'member_left',
      });
      if (sharedBrowserControllerChanged) sharedBrowserRoomIds.push(roomId);
    }

    await tx.delete(roomMessageReactions).where(eq(roomMessageReactions.userId, userId));

    const invitations = await tx
      .delete(roomTargetedInvitations)
      .where(or(
        eq(roomTargetedInvitations.inviterId, userId),
        eq(roomTargetedInvitations.inviteeId, userId),
      ))
      .returning({ id: roomTargetedInvitations.id, inviteeId: roomTargetedInvitations.inviteeId });
    for (const invitation of invitations) {
      await deleteRoomInvitationNotification(tx, invitation.inviteeId, invitation.id);
    }

    await tx.delete(roomInvites).where(eq(roomInvites.createdBy, userId));
    await tx.delete(roomBans).where(eq(roomBans.userId, userId));

    return { roomIds: [...roomIds], sharedBrowserRoomIds };
  }
}
