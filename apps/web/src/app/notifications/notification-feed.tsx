'use client';

import { UserAdd01Icon, Message01Icon, MeetingRoomIcon, Notification02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import Link from 'next/link';
import type { CallAwareNotificationItem as NotificationItem, CallAwareNotificationPage as NotificationPage } from '@/lib/direct-calls/notification-contract';

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently';
}

function notificationHref(item: NotificationItem): string {
  switch (item.kind) {
    case 'friend_request':
      return '/friends?section=requests';
    case 'room_mention':
      return `/rooms/${encodeURIComponent(item.resourceId)}`;
    case 'room_invitation':
      return '/rooms';
    case 'screening_reminder':
      return `/rooms/${encodeURIComponent(item.resourceId)}/screenings`;
    case 'account_password_changed':
    case 'account_email_changed':
      return '/account';
    case 'media_processing_complete':
      return '/media-library/playback/' + encodeURIComponent(item.resourceId);
    case 'direct_message':
    case 'missed_call':
      return item.actor ? `/messages?userId=${encodeURIComponent(item.actor.id)}` : '/messages';
  }
}

function notificationPresentation(item: NotificationItem) {
  const actor = item.actor?.displayName ?? 'Someone';
  switch (item.kind) {
    case 'friend_request': return { title: `Friend request from ${actor}`, category: 'Friend request', action: 'Open friends', unread: 'pending requests' };
    case 'screening_reminder': return { title: `Screening reminder for ${item.resourceName ?? 'a room'}`, category: 'Screening reminder', action: 'View screenings', unread: 'unread reminders' };
    case 'room_mention': return { title: `Mentioned in ${item.resourceName ?? 'a room'} by ${actor}`, category: 'Room mention', action: 'Open room', unread: 'unread mentions' };
    case 'room_invitation': return { title: `${actor} invited you to ${item.resourceName ?? 'a room'}`, category: 'Room invitation', action: 'Review invitations', unread: 'pending invitations' };
    case 'account_password_changed': return { title: 'Your password was changed', category: 'Account security', action: 'Review account', unread: 'security updates' };
    case 'account_email_changed': return { title: 'Your email address was changed', category: 'Account security', action: 'Review account', unread: 'security updates' };
    case 'media_processing_complete': return { title: 'Video processing finished', category: 'Media library', action: 'Open video', unread: 'completed videos' };
    case 'missed_call': return { title: `Missed call from ${actor}`, category: 'Missed call', action: 'Open messages', unread: 'missed calls' };
    case 'direct_message': return { title: item.unreadCount > 1 ? `${item.unreadCount} new messages from ${actor}` : `New message from ${actor}`, category: 'Direct message', action: 'Open messages', unread: 'unread messages' };
  }
}

function NotificationGroup({
  title,
  kind,
  items,
  onMarkRead,
  action,
}: {
  title: string;
  kind: NotificationItem['kind'];
  items: NotificationItem[];
  onMarkRead: (item: NotificationItem) => void;
  action: string | null;
}) {
  if (!items.length) return null;
  return (
    <section
      className="notification-group"
      aria-labelledby={`notification-group-${kind}-${title.replace(/\W+/gu, '-').toLowerCase()}`}
    >
      <div className="notification-group-heading">
        <h3 id={`notification-group-${kind}-${title.replace(/\W+/gu, '-').toLowerCase()}`}>{title}</h3>
        <span>{items.length}</span>
      </div>
      <ul className="notification-list">
        {items.map((item) => {
          const href = notificationHref(item);
          const { title: titleText, category: categoryLabel, action: openLabel, unread: unreadLabel } = notificationPresentation(item);
          return (
            <li key={item.id} className={item.readAt === null ? 'is-unread' : 'is-read'}>
              <span className="notification-kind-mark" aria-hidden="true">
                <HugeiconsIcon
                  icon={
                    item.kind === 'friend_request'
                      ? UserAdd01Icon
                      : item.kind === 'screening_reminder'
                        ? Notification02Icon
                        : item.kind === 'room_mention' || item.kind === 'missed_call' || item.kind === 'media_processing_complete' || item.kind === 'account_password_changed' || item.kind === 'account_email_changed'
                        ? Notification02Icon
                        : item.kind === 'room_invitation'
                          ? MeetingRoomIcon
                          : Message01Icon
                  }
                  size={18}
                />
              </span>
              <div className="notification-copy">
                <strong>{titleText}</strong>
                <span>
                  {categoryLabel} · <time dateTime={item.updatedAt}>{formatTime(item.updatedAt)}</time>
                </span>
                {item.readAt === null && item.unreadCount > 1 ? (
                  <small>
                    {item.unreadCount} {unreadLabel}
                  </small>
                ) : null}
              </div>
              <div className="notification-actions">
                <Link className="button-secondary" href={href}>
                  {openLabel}
                </Link>
                {item.readAt === null ? (
                  <button
                    className="text-action"
                    type="button"
                    onClick={() => onMarkRead(item)}
                    disabled={action !== null}
                    aria-label={`Mark ${titleText} as read`}
                  >
                    {action === item.id ? 'Saving…' : 'Mark read'}
                  </button>
                ) : (
                  <span className="notification-read-label">Read</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NotificationFeed({
  feed,
  refreshing,
  action,
  error,
  notice,
  onRefresh,
  onMarkRead,
  onMarkAll,
  onPage,
}: {
  feed: NotificationPage;
  refreshing: boolean;
  action: string | null;
  error: string;
  notice: string;
  onRefresh: () => void;
  onMarkRead: (item: NotificationItem) => void;
  onMarkAll: () => void;
  onPage: (page: number) => void;
}) {
  const friendUnread = feed.items.filter((item) => item.kind === 'friend_request' && item.readAt === null);
  const messageUnread = feed.items.filter((item) => item.kind === 'direct_message' && item.readAt === null);
  const mentionUnread = feed.items.filter((item) => item.kind === 'room_mention' && item.readAt === null);
  const invitationUnread = feed.items.filter((item) => item.kind === 'room_invitation' && item.readAt === null);
  const screeningUnread = feed.items.filter((item) => item.kind === 'screening_reminder' && item.readAt === null);
  const callsUnread = feed.items.filter((item) => item.kind === 'missed_call' && item.readAt === null);
  const friendRead = feed.items.filter((item) => item.kind === 'friend_request' && item.readAt !== null);
  const messageRead = feed.items.filter((item) => item.kind === 'direct_message' && item.readAt !== null);
  const mentionRead = feed.items.filter((item) => item.kind === 'room_mention' && item.readAt !== null);
  const invitationRead = feed.items.filter((item) => item.kind === 'room_invitation' && item.readAt !== null);
  const screeningRead = feed.items.filter((item) => item.kind === 'screening_reminder' && item.readAt !== null);
  const callsRead = feed.items.filter((item) => item.kind === 'missed_call' && item.readAt !== null);
  const mediaUnread = feed.items.filter((item) => item.kind === 'media_processing_complete' && item.readAt === null);
  const mediaRead = feed.items.filter((item) => item.kind === 'media_processing_complete' && item.readAt !== null);
  const securityUnread = feed.items.filter((item) => (item.kind === 'account_password_changed' || item.kind === 'account_email_changed') && item.readAt === null);
  const securityRead = feed.items.filter((item) => (item.kind === 'account_password_changed' || item.kind === 'account_email_changed') && item.readAt !== null);
  const hasAnyItems = feed.items.length > 0;

  return (
    <section className="notification-feed" aria-labelledby="notification-feed-title" aria-busy={refreshing}>
      <div className="notification-feed-header">
        <div>
          <h2 id="notification-feed-title">
            Notifications <span>{feed.unreadCount} unread</span>
          </h2>
        </div>
        <div className="notification-feed-actions">
          <button className="text-action" type="button" onClick={onRefresh} disabled={refreshing || action !== null}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={onMarkAll}
            disabled={feed.unreadCount === 0 || action !== null}
          >
            {action === 'all' ? 'Marking…' : 'Mark all read'}
          </button>
        </div>
      </div>

      <div className="notification-live-region" role="alert" aria-atomic="true">
        {error}
      </div>
      {error ? (
        <p className="notification-feedback is-error" aria-hidden="true">
          {error}
        </p>
      ) : null}
      <div className="notification-live-region" role="status" aria-live="polite" aria-atomic="true">
        {notice}
      </div>
      {notice ? (
        <p className="notification-feedback" aria-hidden="true">
          {notice}
        </p>
      ) : null}
      {!hasAnyItems ? (
        <p className="notification-empty">
          {feed.totalPages > 1 ? 'No notifications on this page.' : 'No notifications yet.'}
        </p>
      ) : null}
      {hasAnyItems ? (
        <div className="notification-groups">
          <NotificationGroup title="Account security" kind="account_password_changed" items={securityUnread} onMarkRead={onMarkRead} action={action} />
          <NotificationGroup title="Completed videos" kind="media_processing_complete" items={mediaUnread} onMarkRead={onMarkRead} action={action} />
          <NotificationGroup title="Unread missed calls" kind="missed_call" items={callsUnread} onMarkRead={onMarkRead} action={action} />
          <NotificationGroup
            title="Unread friend requests"
            kind="friend_request"
            items={friendUnread}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Unread direct messages"
            kind="direct_message"
            items={messageUnread}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Unread room mentions"
            kind="room_mention"
            items={mentionUnread}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Unread room invitations"
            kind="room_invitation"
            items={invitationUnread}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Unread screening reminders"
            kind="screening_reminder"
            items={screeningUnread}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Read friend requests"
            kind="friend_request"
            items={friendRead}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup title="Read account security" kind="account_password_changed" items={securityRead} onMarkRead={onMarkRead} action={action} />
          <NotificationGroup title="Read completed videos" kind="media_processing_complete" items={mediaRead} onMarkRead={onMarkRead} action={action} />
          <NotificationGroup title="Read missed calls" kind="missed_call" items={callsRead} onMarkRead={onMarkRead} action={action} />
          <NotificationGroup
            title="Read direct messages"
            kind="direct_message"
            items={messageRead}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Read room mentions"
            kind="room_mention"
            items={mentionRead}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Read room invitations"
            kind="room_invitation"
            items={invitationRead}
            onMarkRead={onMarkRead}
            action={action}
          />
          <NotificationGroup
            title="Read screening reminders"
            kind="screening_reminder"
            items={screeningRead}
            onMarkRead={onMarkRead}
            action={action}
          />
        </div>
      ) : null}

      {feed.totalPages > 1 ? (
        <nav className="notification-pagination" aria-label="Notification pages">
          <button
            className="button-secondary"
            type="button"
            onClick={() => onPage(feed.page - 1)}
            disabled={feed.page <= 1 || refreshing}
          >
            Previous
          </button>
          <span>
            Page {feed.page} of {feed.totalPages}
          </span>
          <button
            className="button-secondary"
            type="button"
            onClick={() => onPage(feed.page + 1)}
            disabled={feed.page >= feed.totalPages || refreshing}
          >
            Next
          </button>
        </nav>
      ) : null}
    </section>
  );
}
