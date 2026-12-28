import { DesktopNotificationFeed } from './DesktopNotificationFeed';
import { DesktopNotificationPreferences } from './DesktopNotificationPreferences';
import type { DesktopNotificationItem } from './desktop-notification-contracts';
import { useDesktopNotificationFeed } from './useDesktopNotificationFeed';
import { useDesktopNotificationPreferences } from './useDesktopNotificationPreferences';
import { DesktopNativeNotificationSettings } from './DesktopNativeNotificationSettings';
import type { NativeNotificationSetting } from './desktop-native-notifications';

export function DesktopNotifications({ nativeNotifications, onOpenFriends, onOpenMessages, onOpenRoom, onOpenRoomInvitations, onOpenMediaLibrary, onOpenAccount }: {
  nativeNotifications: NativeNotificationSetting;
  onOpenFriends(): void;
  onOpenMessages(): void;
  onOpenRoom(roomId: string): void;
  onOpenRoomInvitations(): void;
  onOpenMediaLibrary(): void;
  onOpenAccount(): void;
}) {
  const preferences = useDesktopNotificationPreferences();
  const feed = useDesktopNotificationFeed();
  const signedOut = feed.state === 'signed-out' || preferences.state === 'signed-out';

  if (signedOut) {
    return (
      <article className="desktop-notification-status-card" role="status">
        <h2>Sign in to see notifications</h2>
        <p>In Account, sign out and sign back in to view notifications and settings.</p>
      </article>
    );
  }

  if (feed.state === 'loading' && !feed.feed) {
    return <article className="desktop-notification-status-card" role="status" aria-live="polite"><p>Loading notifications…</p></article>;
  }

  if (feed.state === 'unavailable' && !feed.feed) {
    return (
      <article className="desktop-notification-status-card" role="status">
        <h2>Notifications are unavailable</h2>
        <p>{feed.error || 'Unable to load notifications. Try again.'}</p>
        <button className="secondary-button" type="button" onClick={() => void feed.loadNotifications(true)} disabled={feed.refreshing}>Try again</button>
      </article>
    );
  }

  if (!feed.feed) return null;
  const onOpen = (item: DesktopNotificationItem) => {
    if (item.kind === 'friend_request') onOpenFriends();
    else if (item.kind === 'direct_message' || item.kind === 'missed_call') onOpenMessages();
    else if (item.kind === 'room_mention') onOpenRoom(item.resourceId);
    else if (item.kind === 'room_invitation') onOpenRoomInvitations();
    else if (item.kind === 'media_processing_complete') onOpenMediaLibrary();
    else onOpenAccount();
  };

  return (
    <div className="desktop-notifications">
      <DesktopNotificationFeed
        feed={feed.feed}
        refreshing={feed.refreshing}
        action={feed.action}
        error={feed.error}
        feedback={feed.feedback}
        onRefresh={() => void feed.loadNotifications(false)}
        onMarkRead={(item) => void feed.markOne(item)}
        onMarkAll={() => void feed.markAll()}
        onPage={feed.goToPage}
        onOpen={onOpen}
      />
      <DesktopNotificationPreferences
        state={preferences.state}
        preferences={preferences.preferences}
        saving={preferences.saving}
        error={preferences.error}
        onChange={(key, value) => void preferences.update(key, value)}
        onRetry={() => void preferences.load(true)}
      />
      <DesktopNativeNotificationSettings setting={nativeNotifications} />
    </div>
  );
}
