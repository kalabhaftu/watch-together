import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import {
  roomMembers,
  roomPresenceSessions,
  roomTargetedInvitations,
  rooms,
  sharedBrowserGatewayGrants,
  sharedBrowserSessions,
  userPresence,
} from '../database/schema.js';
import {
  deleteRoomInvitationNotification,
  deleteRoomMentionNotification,
  deleteScreeningReminderNotifications,
  type NotificationTransaction,
} from '../notifications/notification-writer.js';
import { recordRoomActivity, type RoomActivityKind } from './room-activity-writer.js';

export type RoomMemberRemovalTransaction = NotificationTransaction & Pick<ApplicationDatabase, 'execute'>;

export async function removeRoomMemberInTransaction(
  tx: RoomMemberRemovalTransaction,
  input: { roomId: string; actorId: string; memberId: string; activityType: RoomActivityKind },
): Promise<boolean> {
  let sharedBrowserControllerChanged = false;
  await tx
    .delete(roomMembers)
    .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.userId, input.memberId)));

  const [browserSession] = await tx
    .select({
      id: sharedBrowserSessions.id,
      controllerUserId: sharedBrowserSessions.controllerUserId,
      revision: sharedBrowserSessions.revision,
      status: sharedBrowserSessions.status,
    })
    .from(sharedBrowserSessions)
    .where(and(
      eq(sharedBrowserSessions.roomId, input.roomId),
      inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
    ))
    .for('update')
    .limit(1);
  if (browserSession) {
    const controllerRemoved = browserSession.controllerUserId === input.memberId;
    await tx
      .update(sharedBrowserGatewayGrants)
      .set({ revokedAt: new Date() })
      .where(and(
        eq(sharedBrowserGatewayGrants.sessionId, browserSession.id),
        isNull(sharedBrowserGatewayGrants.revokedAt),
        ...(controllerRemoved ? [] : [eq(sharedBrowserGatewayGrants.userId, input.memberId)]),
      ));

    if (controllerRemoved) {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, input.roomId))
        .limit(1);
      const canContinue = browserSession.status === 'running' && browserSession.revision < 2_147_483_647;
      await tx
        .update(sharedBrowserSessions)
        .set({
          controllerUserId: room?.ownerId ?? null,
          revision: canContinue ? browserSession.revision + 1 : browserSession.revision,
          status: canContinue ? 'running' : 'stopping',
          updatedAt: new Date(),
        })
        .where(eq(sharedBrowserSessions.id, browserSession.id));
      sharedBrowserControllerChanged = true;
    }
  }

  await tx
    .delete(roomPresenceSessions)
    .where(and(eq(roomPresenceSessions.userId, input.memberId), eq(roomPresenceSessions.roomId, input.roomId)));
  await tx
    .update(userPresence)
    .set({ roomId: null })
    .where(and(eq(userPresence.userId, input.memberId), eq(userPresence.roomId, input.roomId)));
  await deleteRoomMentionNotification(tx, input.memberId, input.roomId);
  await deleteScreeningReminderNotifications(tx, input.roomId, input.memberId);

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
  return sharedBrowserControllerChanged;
}
