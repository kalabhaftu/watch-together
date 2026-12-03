import { Injectable } from '@nestjs/common';
import { asc, eq, inArray, or } from 'drizzle-orm';
import type { AccountDeletionTransaction } from '../account-deletion/account-deletion.types.js';
import {
  roomBans,
  roomInvites,
  roomMembers,
  roomMessageReactions,
  rooms,
  roomTargetedInvitations,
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
    return currentMembers.map((row) => row.roomId);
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

  /** Removes private account associations while retaining authored room history and shared content. */
  async removeAccountFromRooms(
    userId: string,
    roomIds: readonly string[],
    tx: AccountDeletionTransaction,
  ): Promise<string[]> {
    for (const roomId of roomIds) {
      await removeRoomMemberInTransaction(tx, {
        roomId,
        actorId: userId,
        memberId: userId,
        activityType: 'member_left',
      });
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

    return [...roomIds];
  }
}
