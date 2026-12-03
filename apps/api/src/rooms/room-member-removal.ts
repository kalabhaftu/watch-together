import { and, eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, roomTargetedInvitations, rooms, userPresence } from '../database/schema.js';
import {
  deleteRoomInvitationNotification,
  deleteRoomMentionNotification,
  type NotificationTransaction,
} from '../notifications/notification-writer.js';
import { recordRoomActivity, type RoomActivityKind } from './room-activity-writer.js';

export type RoomMemberRemovalTransaction = NotificationTransaction & Pick<ApplicationDatabase, 'execute'>;

export async function removeRoomMemberInTransaction(
  tx: RoomMemberRemovalTransaction,
  input: { roomId: string; actorId: string; memberId: string; activityType: RoomActivityKind },
): Promise<void> {
  await tx
    .delete(roomMembers)
    .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.userId, input.memberId)));
  await tx
    .update(userPresence)
    .set({ roomId: null })
    .where(and(eq(userPresence.userId, input.memberId), eq(userPresence.roomId, input.roomId)));
  await deleteRoomMentionNotification(tx, input.memberId, input.roomId);

  const now = new Date();
  const revokedInvitations = await tx
    .update(roomTargetedInvitations)
    .set({ status: 'revoked', resolvedAt: now })
    .where(and(
      eq(roomTargetedInvitations.roomId, input.roomId),
      eq(roomTargetedInvitations.inviteeId, input.memberId),
      eq(roomTargetedInvitations.status, 'pending'),
    ))
    .returning({ id: roomTargetedInvitations.id });
  for (const invitation of revokedInvitations) {
    await deleteRoomInvitationNotification(tx, input.memberId, invitation.id);
  }

  await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, input.roomId));
  await recordRoomActivity(tx, {
    roomId: input.roomId,
    type: input.activityType,
    actorId: input.actorId,
    subjectId: input.memberId,
  });
}
