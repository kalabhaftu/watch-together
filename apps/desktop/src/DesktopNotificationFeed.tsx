import { HugeiconsIcon } from '@hugeicons/react';
import { MeetingRoomIcon, Message01Icon, Notification02Icon, UserAdd01Icon } from '@hugeicons/core-free-icons';
import type { DesktopNotificationItem, DesktopNotificationPage } from './desktop-notification-contracts';

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Recently';
}

function NotificationGroup({ title, items, action, onMarkRead, onOpen }: {
  title: string;
  items: DesktopNotificationItem[];
  action: string | null;
  onMarkRead(item: DesktopNotificationItem): void;
  onOpen(item: DesktopNotificationItem): void;
}) {
  if (!items.length) return null;
  const headingId = `desktop-notification-group-${title.replace(/\W+/gu, '-').toLowerCase()}`;
  return (
    <section className="desktop-notification-group" aria-labelledby={headingId}>
      <header className="desktop-notification-group-heading"><h3 id={headingId}>{title}</h3><span>{items.length}</span></header>
      <ul className="desktop-notification-list">
        {items.map((item) => {
          const actor = item.actor?.displayName ?? 'Someone';
          const titleText = item.kind === 'friend_request'
            ? `Friend request from ${actor}`
            : item.kind === 'missed_call' ? `Missed call from ${actor}`
            : item.kind === 'direct_message'
              ? item.unreadCount > 1 ? `${item.unreadCount} new messages from ${actor}` : `New message from ${actor}`
              : item.kind === 'room_mention'
                ? item.unreadCount > 1 ? `${item.unreadCount} new mentions${item.resourceName ? ` in ${item.resourceName}` : ' in a room'}` : `${actor} mentioned you${item.resourceName ? ` in ${item.resourceName}` : ' in a room'}`
                : `Invitation to ${item.resourceName ?? 'a room'} from ${actor}`;
          const category = item.kind === 'friend_request'
            ? 'Friend request'
            : item.kind === 'missed_call' ? 'Missed call' : item.kind === 'direct_message' ? 'Direct message' : item.kind === 'room_mention' ? 'Room mention' : 'Room invitation';
          const openLabel = item.kind === 'friend_request'
            ? 'Open friends'
            : item.kind === 'direct_message' || item.kind === 'missed_call' ? 'Open messages' : item.kind === 'room_mention' ? 'Open room' : 'Review invitations';
          return (
            <li key={item.id} className={item.readAt === null ? 'is-unread' : 'is-read'}>
              <span className="desktop-notification-kind" aria-hidden="true"><HugeiconsIcon icon={item.kind === 'friend_request' ? UserAdd01Icon : item.kind === 'direct_message' ? Message01Icon : item.kind === 'room_invitation' ? MeetingRoomIcon : Notification02Icon} size={20} /></span>
              <span className="desktop-notification-copy">
                <strong>{titleText}</strong>
                <small>{category} · {formatTime(item.updatedAt)}</small>
                {item.readAt === null && item.unreadCount > 1 ? <small className="desktop-notification-unread-count">{item.unreadCount} unread {item.kind === 'room_mention' ? 'mentions' : 'messages'}</small> : null}
              </span>
              <span className="desktop-notification-actions">
                <button className="secondary-button" type="button" onClick={() => onOpen(item)}>
                  {openLabel}
                </button>
                {item.readAt === null ? (
                  <button className="text-button" type="button" onClick={() => onMarkRead(item)} disabled={action !== null} aria-label={`Mark ${titleText} as read`}>
                    {action === item.id ? 'Saving…' : 'Mark read'}
                  </button>
                ) : <span className="desktop-notification-read-label">Read</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DesktopNotificationFeed({
  feed,
  refreshing,
  action,
  error,
  feedback,
  onRefresh,
  onMarkRead,
  onMarkAll,
  onPage,
  onOpen,
}: {
  feed: DesktopNotificationPage;
  refreshing: boolean;
  action: string | null;
  error: string;
  feedback: string;
  onRefresh(): void;
  onMarkRead(item: DesktopNotificationItem): void;
  onMarkAll(): void;
  onPage(page: number): void;
  onOpen(item: DesktopNotificationItem): void;
}) {
  const unread = feed.items.filter((item) => item.readAt === null);
  const earlier = feed.items.filter((item) => item.readAt !== null);

  return (
    <section className="desktop-notification-card" aria-labelledby="desktop-notification-feed-title" aria-busy={refreshing}>
      <header className="desktop-notification-feed-heading">
        <div><h2 id="desktop-notification-feed-title">Notifications <span>{feed.unreadCount} unread</span></h2></div>
        <span className="desktop-notification-feed-controls">
          <button className="text-button" type="button" onClick={onRefresh} disabled={refreshing || action !== null}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
          <button className="secondary-button" type="button" onClick={onMarkAll} disabled={feed.unreadCount === 0 || action !== null}>{action === 'all' ? 'Marking…' : 'Mark all read'}</button>
        </span>
      </header>
      {error ? <p className="desktop-notification-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-notification-feedback" role="status" aria-live="polite">{feedback}</p> : null}
      {feed.items.length === 0 ? <p className="desktop-notification-empty">{feed.totalPages > 1 ? 'No notifications on this page.' : 'No notifications yet.'}</p> : null}
      {feed.items.length > 0 ? (
        <div className="desktop-notification-groups">
          <NotificationGroup title="Unread" items={unread} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Earlier" items={earlier} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
        </div>
      ) : null}
      {feed.totalPages > 1 ? (
        <nav className="desktop-notification-pagination" aria-label="Notification pages">
          <button className="secondary-button" type="button" onClick={() => onPage(feed.page - 1)} disabled={feed.page <= 1 || refreshing}>Previous</button>
          <span>Page {feed.page} of {feed.totalPages}</span>
          <button className="secondary-button" type="button" onClick={() => onPage(feed.page + 1)} disabled={feed.page >= feed.totalPages || refreshing}>Next</button>
        </nav>
      ) : null}
    </section>
  );
}
