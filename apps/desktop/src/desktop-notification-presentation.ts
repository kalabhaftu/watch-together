import type { DesktopNotificationItem } from './desktop-notification-contracts';

export function notificationPresentation(item: DesktopNotificationItem) {
  const actor = item.actor?.displayName ?? 'Someone';
  switch (item.kind) {
    case 'friend_request': return { title: `Friend request from ${actor}`, category: 'Friend request', action: 'Open friends', unit: 'requests' };
    case 'missed_call': return { title: `Missed call from ${actor}`, category: 'Missed call', action: 'Open messages', unit: 'calls' };
    case 'direct_message': return { title: item.unreadCount > 1 ? `${item.unreadCount} new messages from ${actor}` : `New message from ${actor}`, category: 'Direct message', action: 'Open messages', unit: 'messages' };
    case 'room_mention': return { title: item.unreadCount > 1 ? `${item.unreadCount} new mentions${item.resourceName ? ` in ${item.resourceName}` : ' in a room'}` : `${actor} mentioned you${item.resourceName ? ` in ${item.resourceName}` : ' in a room'}`, category: 'Room mention', action: 'Open room', unit: 'mentions' };
    case 'room_invitation': return { title: `Invitation to ${item.resourceName ?? 'a room'} from ${actor}`, category: 'Room invitation', action: 'Review invitations', unit: 'invitations' };
    case 'media_processing_complete': return { title: 'Video processing finished', category: 'Media library', action: 'Open library', unit: 'videos' };
    case 'account_password_changed': return { title: 'Your password was changed', category: 'Account security', action: 'Review account', unit: 'security updates' };
    case 'account_email_changed': return { title: 'Your email address was changed', category: 'Account security', action: 'Review account', unit: 'security updates' };
  }
}
