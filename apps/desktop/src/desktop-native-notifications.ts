import type { UnifiedNotificationPreferences } from '../../../packages/contracts/notification-unified-preferences';
import type { DesktopNotificationKind } from './desktop-notification-contracts';

export type NativeNotificationSetting = {
  available: boolean;
  enabled: boolean;
  message: string;
  setEnabled(value: boolean): void;
};

export function permitsNativeNotification(kind: DesktopNotificationKind, preferences: UnifiedNotificationPreferences): boolean {
  switch (kind) {
    case 'friend_request': return preferences.friendRequests;
    case 'direct_message':
    case 'missed_call': return preferences.directMessages;
    case 'room_mention': return preferences.roomMentions;
    case 'room_invitation': return preferences.roomInvitations;
    case 'media_processing_complete': return preferences.mediaProcessing;
    case 'account_password_changed':
    case 'account_email_changed': return preferences.accountSecurity;
  }
}

export function nativeNotificationStorageKey(origin: string, accountId: string): string {
  return `watch:desktop-native-notifications:${JSON.stringify([origin, accountId])}`;
}
