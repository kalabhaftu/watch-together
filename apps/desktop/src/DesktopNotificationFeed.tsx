import type { DesktopNotificationItem, DesktopNotificationKind, DesktopNotificationPage } from './desktop-notification-contracts';

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Recently';
}

function NotificationGroup({ title, kind, items, action, onMarkRead, onOpen }: {
  title: string;
  kind: DesktopNotificationKind;
  items: DesktopNotificationItem[];
  action: string | null;
  onMarkRead(item: DesktopNotificationItem): void;
  onOpen(item: DesktopNotificationItem): void;
}) {
  if (!items.length) return null;
  const headingId = `desktop-notification-group-${kind}-${title.replace(/\W+/gu, '-').toLowerCase()}`;
  return (
    <section className="desktop-notification-group" aria-labelledby={headingId}>
      <header className="desktop-notification-group-heading"><h3 id={headingId}>{title}</h3><span>{items.length}</span></header>
      <ul className="desktop-notification-list">
        {items.map((item) => {
          const actor = item.actor?.displayName ?? 'Someone';
          const titleText = item.kind === 'friend_request'
            ? `Friend request from ${actor}`
            : item.kind === 'direct_message'
              ? item.unreadCount > 1 ? `${item.unreadCount} new messages from ${actor}` : `New message from ${actor}`
              : item.kind === 'room_mention'
                ? item.unreadCount > 1 ? `${item.unreadCount} new mentions${item.resourceName ? ` in ${item.resourceName}` : ' in a room'}` : `${actor} mentioned you${item.resourceName ? ` in ${item.resourceName}` : ' in a room'}`
                : `Invitation to ${item.resourceName ?? 'a room'} from ${actor}`;
          const category = item.kind === 'friend_request'
            ? 'Friend request'
            : item.kind === 'direct_message' ? 'Direct message' : item.kind === 'room_mention' ? 'Room mention' : 'Room invitation';
          const openLabel = item.kind === 'friend_request'
            ? 'Open friends'
            : item.kind === 'direct_message' ? 'Open messages' : item.kind === 'room_mention' ? 'Open room' : 'Review invitations';
          return (
            <li key={item.id} className={item.readAt === null ? 'is-unread' : 'is-read'}>
              <span className="desktop-notification-kind" aria-hidden="true">{item.kind === 'friend_request' ? 'F' : item.kind === 'direct_message' ? 'M' : item.kind === 'room_mention' ? '@' : 'I'}</span>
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
  const unreadFriendRequests = feed.items.filter((item) => item.kind === 'friend_request' && item.readAt === null);
  const unreadDirectMessages = feed.items.filter((item) => item.kind === 'direct_message' && item.readAt === null);
  const readFriendRequests = feed.items.filter((item) => item.kind === 'friend_request' && item.readAt !== null);
  const readDirectMessages = feed.items.filter((item) => item.kind === 'direct_message' && item.readAt !== null);
  const unreadRoomMentions = feed.items.filter((item) => item.kind === 'room_mention' && item.readAt === null);
  const readRoomMentions = feed.items.filter((item) => item.kind === 'room_mention' && item.readAt !== null);
  const unreadRoomInvitations = feed.items.filter((item) => item.kind === 'room_invitation' && item.readAt === null);
  const readRoomInvitations = feed.items.filter((item) => item.kind === 'room_invitation' && item.readAt !== null);

  return (
    <section className="desktop-notification-card" aria-labelledby="desktop-notification-feed-title" aria-busy={refreshing}>
      <header className="desktop-notification-feed-heading">
        <div><p className="eyebrow">Recent activity</p><h2 id="desktop-notification-feed-title">Notifications <span>{feed.unreadCount} unread</span></h2></div>
        <span className="desktop-notification-feed-controls">
          <button className="text-button" type="button" onClick={onRefresh} disabled={refreshing || action !== null}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
          <button className="secondary-button" type="button" onClick={onMarkAll} disabled={feed.unreadCount === 0 || action !== null}>{action === 'all' ? 'Marking…' : 'Mark all read'}</button>
        </span>
      </header>
      {error ? <p className="desktop-notification-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-notification-feedback" role="status" aria-live="polite">{feedback}</p> : null}
      {feed.items.length === 0 ? <p className="desktop-notification-empty">{feed.totalPages > 1 ? 'There are no notifications on this page.' : 'You do not have any notifications yet.'}</p> : null}
      {feed.items.length > 0 ? (
        <div className="desktop-notification-groups">
          <NotificationGroup title="Unread friend requests" kind="friend_request" items={unreadFriendRequests} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Unread direct messages" kind="direct_message" items={unreadDirectMessages} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Unread room mentions" kind="room_mention" items={unreadRoomMentions} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Unread room invitations" kind="room_invitation" items={unreadRoomInvitations} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Read friend requests" kind="friend_request" items={readFriendRequests} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Read direct messages" kind="direct_message" items={readDirectMessages} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Read room mentions" kind="room_mention" items={readRoomMentions} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
          <NotificationGroup title="Read room invitations" kind="room_invitation" items={readRoomInvitations} action={action} onMarkRead={onMarkRead} onOpen={onOpen} />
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
