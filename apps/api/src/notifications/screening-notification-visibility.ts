import { and, sql } from 'drizzle-orm';
import { userNotifications } from '../database/schema.js';

/** Screening notifications are room-scoped and must disappear when membership ends. */
export function visibleNotificationKinds(includeScreenings: boolean, includeCalls = false, includeMedia = false, includeSecurity = false) {
  const screenings = includeScreenings ? sql`(${userNotifications.kind} <> 'screening_reminder' OR EXISTS (
    SELECT 1 FROM room_members AS screening_member
    WHERE screening_member.room_id = ${userNotifications.resourceId}
      AND screening_member.user_id = ${userNotifications.userId}
  ))` : sql`${userNotifications.kind} <> 'screening_reminder'`;
  const calls = includeCalls ? sql`(${userNotifications.kind} <> 'missed_call' OR EXISTS (
    SELECT 1 FROM direct_calls AS dc
    JOIN direct_conversations AS conversation ON conversation.id = dc.conversation_id
    JOIN friendships AS friendship ON friendship.user_one_id = conversation.user_one_id
      AND friendship.user_two_id = conversation.user_two_id
    JOIN users AS caller ON caller.id = dc.caller_id AND caller.deleted_at IS NULL
    JOIN users AS callee ON callee.id = dc.callee_id AND callee.deleted_at IS NULL
    WHERE dc.id = ${userNotifications.resourceId} AND dc.callee_id = ${userNotifications.userId}
      AND NOT EXISTS (SELECT 1 FROM user_blocks AS b
        WHERE (b.blocker_id = dc.caller_id AND b.blocked_id = dc.callee_id)
           OR (b.blocker_id = dc.callee_id AND b.blocked_id = dc.caller_id))
  ))` : sql`${userNotifications.kind} <> 'missed_call'`;
  const media = includeMedia ? sql`(${userNotifications.kind} <> 'media_processing_complete' OR EXISTS (
    SELECT 1 FROM media_assets AS asset
    WHERE asset.id = ${userNotifications.resourceId} AND asset.owner_id = ${userNotifications.userId}
  ))` : sql`${userNotifications.kind} <> 'media_processing_complete'`;
  const security = includeSecurity ? sql`(${userNotifications.kind} NOT IN ('account_password_changed', 'account_email_changed') OR ${userNotifications.resourceId} = ${userNotifications.userId})`
    : sql`${userNotifications.kind} NOT IN ('account_password_changed', 'account_email_changed')`;
  return and(screenings, calls, media, security);
}
