import { and, eq, inArray } from 'drizzle-orm';
import type { AccountDeletionTransaction } from '../account-deletion/account-deletion.types.js';
import { roomPlayback, rooms, roomTargetedInvitations, sharedBrowserSessions, userNotifications } from '../database/schema.js';
import { deleteRoomInvitationNotification, deleteScreeningReminderNotifications } from '../notifications/notification-writer.js';

export type DeletedRoomResources = {
  roomId: string;
  browserSessions: Array<{ id: string; supervisorSessionId: string | null }>;
  playbackSessionId: string | null;
};

/** The caller must hold the room update lock and authorize deletion first. */
export async function deleteLockedRoom(tx: AccountDeletionTransaction, roomId: string): Promise<DeletedRoomResources> {
  const invitations = await tx.select({ id: roomTargetedInvitations.id, inviteeId: roomTargetedInvitations.inviteeId })
    .from(roomTargetedInvitations).where(eq(roomTargetedInvitations.roomId, roomId));
  for (const invitation of invitations) await deleteRoomInvitationNotification(tx, invitation.inviteeId, invitation.id);
  await tx.delete(userNotifications).where(and(eq(userNotifications.kind, 'room_mention'), eq(userNotifications.resourceId, roomId)));
  await deleteScreeningReminderNotifications(tx, roomId);
  const browserSessions = await tx.select({ id: sharedBrowserSessions.id, supervisorSessionId: sharedBrowserSessions.supervisorSessionId })
    .from(sharedBrowserSessions).where(and(eq(sharedBrowserSessions.roomId, roomId),
      inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']))).for('update');
  const [playback] = await tx.select({ sessionId: roomPlayback.streamSessionId }).from(roomPlayback)
    .where(eq(roomPlayback.roomId, roomId)).limit(1);
  await tx.delete(rooms).where(eq(rooms.id, roomId));
  return { roomId, browserSessions, playbackSessionId: playback?.sessionId ?? null };
}
