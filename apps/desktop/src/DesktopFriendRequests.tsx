import type { FriendRequest } from '../../../packages/contracts/friends';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';

function requestDateLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Sent recently';
  return `Sent ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}`;
}

function avatarLetter(displayName: string): string {
  return Array.from(displayName)[0]?.toUpperCase() ?? 'W';
}

export function DesktopFriendRequests({
  accountId,
  incomingRequests,
  outgoingRequests,
  busy,
  busyAction,
  onAccept,
  onDecline,
  onCancel,
}: {
  accountId: string;
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  busy: boolean;
  busyAction: string | null;
  onAccept(request: FriendRequest): void;
  onDecline(request: FriendRequest): void;
  onCancel(request: FriendRequest): void;
}) {
  return (
    <>
      <RequestSection
        accountId={accountId}
        title="Incoming requests"
        description="People who would like to add you."
        requests={incomingRequests}
        emptyMessage="No incoming requests right now."
        busy={busy}
        action={(request, kind) => kind === 'accept' && busyAction === `accept:${request.id}` ? 'Accepting…' : kind === 'remove' && busyAction === `decline:${request.id}` ? 'Declining…' : null}
        onAccept={onAccept}
        onRemove={onDecline}
      />
      <RequestSection
        accountId={accountId}
        title="Sent requests"
        description="Requests waiting for a response."
        requests={outgoingRequests}
        emptyMessage="You have no pending requests."
        busy={busy}
        action={(request, kind) => kind === 'remove' && busyAction === `cancel:${request.id}` ? 'Cancelling…' : null}
        onRemove={onCancel}
      />
    </>
  );
}

function RequestSection({
  accountId,
  title,
  description,
  requests,
  emptyMessage,
  busy,
  action,
  onAccept,
  onRemove,
}: {
  accountId: string;
  title: string;
  description: string;
  requests: FriendRequest[];
  emptyMessage: string;
  busy: boolean;
  action(request: FriendRequest, kind: 'accept' | 'remove'): string | null;
  onAccept?(request: FriendRequest): void;
  onRemove(request: FriendRequest): void;
}) {
  return (
    <section className="desktop-friends-card" aria-label={title}>
      <header className="desktop-friends-heading">
        <div><p className="eyebrow">Friend requests</p><h2>{title} <span>{requests.length}</span></h2><p>{description}</p></div>
      </header>
      {requests.length > 0 ? (
        <ul className="desktop-friends-list">
          {requests.map((request) => (
            <li className="desktop-friend-row" key={request.id}>
              <DesktopProfileAvatar viewerId={accountId} targetId={request.user.id} initials={avatarLetter(request.user.displayName)} />
              <span className="desktop-friend-copy"><strong>{request.user.displayName}</strong><span>@{request.user.username}</span><small>{requestDateLabel(request.createdAt)}</small></span>
              <span className="desktop-friend-request-actions">
                {onAccept ? <button className="primary-button" type="button" onClick={() => onAccept(request)} disabled={busy}>{action(request, 'accept') ?? 'Accept'}</button> : null}
                <button className="secondary-button" type="button" onClick={() => onRemove(request)} disabled={busy}>{action(request, 'remove') ?? (onAccept ? 'Decline' : 'Cancel')}</button>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="desktop-friends-empty">{emptyMessage}</p>}
    </section>
  );
}
