import type { userNotifications, userNotificationPreferences } from '../database/schema.js';

export function notificationPreferenceEnabled(
  kind: (typeof userNotifications.$inferSelect)['kind'],
  preferences: typeof userNotificationPreferences.$inferSelect | undefined,
): boolean {
  if (!preferences) return true;
  if (kind === 'friend_request') return preferences.friendRequestsEnabled;
  if (kind === 'direct_message' || kind === 'missed_call') return preferences.directMessagesEnabled;
  if (kind === 'room_mention') return preferences.roomMentionsEnabled;
  if (kind === 'screening_reminder') return true;
  if (kind === 'media_processing_complete') return preferences.mediaProcessingEnabled;
  if (kind === 'account_password_changed' || kind === 'account_email_changed') return preferences.accountSecurityEnabled;
  return preferences.roomInvitationsEnabled;
}
