import { Injectable } from '@nestjs/common';
import { and, asc, eq, exists, inArray, ne, notExists, or } from 'drizzle-orm';
import type { AccountDeletionTransaction } from '../account-deletion/account-deletion.types.js';
import {
  messageAttachments,
  roomActivity,
  roomBans,
  roomInvites,
  roomMediaShares,
  roomMembers,
  roomMessageReactions,
  roomMessages,
  roomPlayback,
  roomQueueItems,
  rooms,
  roomTargetedInvitations,
  roomWatchlistItems,
  sharedBrowserSessions,
} from '../database/schema.js';
import { deleteRoomInvitationNotification } from '../notifications/notification-writer.js';
import { removeRoomMemberInTransaction } from './room-member-removal.js';

@Injectable()
export class RoomAccountDeletionService {
  /** Locks member and invitation-related rooms in sorted ID order before the caller locks the account. */
  async lockMemberRooms(userId: string, tx: AccountDeletionTransaction): Promise<string[]> {
    const [memberRows, targetedInvitationRows, reusableInviteRows] = await Promise.all([
      tx
        .select({ roomId: roomMembers.roomId })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId)),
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

  /** Called after the account row is locked to reject deletion while it still owns rooms. */
  async ownedRoomIds(userId: string, tx: AccountDeletionTransaction): Promise<string[]> {
    const rows = await tx
      .select({ roomId: rooms.id })
      .from(rooms)
      .where(eq(rooms.ownerId, userId))
      .orderBy(asc(rooms.id));

    return rows.map((row) => row.roomId);
  }

  /** Only for an authenticated guest clear, after locking rooms, account and session. */
  async deleteUnusedOwnedRooms(
    userId: string,
    lockedRoomIds: readonly string[],
    tx: AccountDeletionTransaction,
  ): Promise<Set<string>> {
    if (!lockedRoomIds.length) return new Set();
    // Activity rows are capped. The monotonic sequence also rules out older
    // joins, transfers and invitations which have fallen out of that history.
    const deleted = await tx.delete(rooms).where(and(
      inArray(rooms.id, [...lockedRoomIds]),
      eq(rooms.ownerId, userId),
      eq(rooms.activitySequence, 1),
      eq(rooms.messageSequence, 0),
      eq(rooms.queueRevision, 0),
      eq(rooms.description, ''),
      exists(tx.select({ id: roomActivity.id }).from(roomActivity).where(and(
        eq(roomActivity.roomId, rooms.id),
        eq(roomActivity.type, 'room_created'),
        eq(roomActivity.actorId, userId),
        eq(roomActivity.sequence, 1),
      ))),
      exists(tx.select({ id: roomMembers.userId }).from(roomMembers).where(and(
        eq(roomMembers.roomId, rooms.id),
        eq(roomMembers.userId, userId),
        eq(roomMembers.role, 'owner'),
      ))),
      notExists(tx.select({ id: roomMembers.userId }).from(roomMembers).where(and(
        eq(roomMembers.roomId, rooms.id),
        ne(roomMembers.userId, userId),
      ))),
      // Guest sessions require an invite. Refuse even unused or expired links.
      notExists(tx.select().from(roomInvites).where(eq(roomInvites.roomId, rooms.id))),
      notExists(tx.select().from(roomTargetedInvitations).where(eq(roomTargetedInvitations.roomId, rooms.id))),
      notExists(tx.select().from(roomBans).where(eq(roomBans.roomId, rooms.id))),
      notExists(tx.select().from(roomMessages).where(eq(roomMessages.roomId, rooms.id))),
      notExists(tx.select().from(messageAttachments).where(eq(messageAttachments.roomId, rooms.id))),
      notExists(tx.select().from(roomWatchlistItems).where(eq(roomWatchlistItems.roomId, rooms.id))),
      notExists(tx.select().from(roomMediaShares).where(eq(roomMediaShares.roomId, rooms.id))),
      notExists(tx.select().from(roomPlayback).where(eq(roomPlayback.roomId, rooms.id))),
      notExists(tx.select().from(roomQueueItems).where(eq(roomQueueItems.roomId, rooms.id))),
      notExists(tx.select().from(sharedBrowserSessions).where(eq(sharedBrowserSessions.roomId, rooms.id))),
    )).returning({ id: rooms.id });
    return new Set(deleted.map(({ id }) => id));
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
