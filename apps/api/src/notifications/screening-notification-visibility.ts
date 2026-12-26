import { ne, sql } from 'drizzle-orm';
import { userNotifications } from '../database/schema.js';

/** Screening notifications are room-scoped and must disappear when membership ends. */
export function visibleNotificationKinds(includeScreenings: boolean) {
  if (!includeScreenings) return ne(userNotifications.kind, 'screening_reminder');
  return sql`(${userNotifications.kind} <> 'screening_reminder' OR EXISTS (
    SELECT 1 FROM room_members AS screening_member
    WHERE screening_member.room_id = ${userNotifications.resourceId}
      AND screening_member.user_id = ${userNotifications.userId}
  ))`;
}
