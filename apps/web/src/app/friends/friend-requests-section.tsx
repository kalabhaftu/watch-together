'use client';

import type { FriendRequest } from './friends-client';
import { ProfileAvatar } from '../profile-photos/profile-avatar';
import styles from './friends-panel.module.css';

export function FriendRequestsSection({
  incomingRequests,
  outgoingRequests,
  busy,
  onAccept,
  onDecline,
  onCancel,
  onBlock,
}: {
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  busy: boolean;
  onAccept: (request: FriendRequest) => void;
  onDecline: (request: FriendRequest) => void;
  onCancel: (request: FriendRequest) => void;
  onBlock: (request: FriendRequest) => void;
}) {
  return (
    <>
      <section className={styles.section} aria-labelledby="incoming-title">
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="incoming-title">Incoming requests</h2>
            <p>Accept or decline a request.</p>
          </div>
          <span className={styles.count}>{incomingRequests.length}</span>
        </div>
        {incomingRequests.length ? (
          <ul className={styles.friendList}>
            {incomingRequests.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                mode="incoming"
                busy={busy}
                onAccept={() => onAccept(request)}
                onRemove={() => onDecline(request)}
                onBlock={() => onBlock(request)}
              />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>No new requests.</p>
        )}
      </section>

      <section className={styles.section} aria-labelledby="outgoing-title">
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="outgoing-title">Sent requests</h2>
            <p>Waiting for a reply.</p>
          </div>
          <span className={styles.count}>{outgoingRequests.length}</span>
        </div>
        {outgoingRequests.length ? (
          <ul className={styles.friendList}>
            {outgoingRequests.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                mode="outgoing"
                busy={busy}
                onAccept={() => undefined}
                onRemove={() => onCancel(request)}
                onBlock={() => onBlock(request)}
              />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>No pending requests.</p>
        )}
      </section>
    </>
  );
}

function RequestRow({
  request,
  mode,
  busy,
  onAccept,
  onRemove,
  onBlock,
}: {
  request: FriendRequest;
  mode: 'incoming' | 'outgoing';
  busy: boolean;
  onAccept: () => void;
  onRemove: () => void;
  onBlock: () => void;
}) {
  return (
    <li className={styles.friendRow}>
      <ProfileAvatar
        userId={request.user.id}
        initials={Array.from(request.user.displayName.trim())[0]?.toUpperCase() ?? 'W'}
        className={styles.avatar}
      />
      <span className={styles.friendCopy}>
        <strong>{request.user.displayName}</strong>
        <span>@{request.user.username}</span>
      </span>
      <span className={styles.requestActions}>
        {mode === 'incoming' ? (
          <button className={`button-primary ${styles.requestButton}`} type="button" onClick={onAccept} disabled={busy}>
            Accept
          </button>
        ) : null}
        <button className={styles.rowAction} type="button" onClick={onRemove} disabled={busy}>
          {mode === 'incoming' ? 'Decline' : 'Cancel'}
        </button>
        <button
          className={styles.rowAction}
          type="button"
          onClick={onBlock}
          disabled={busy}
          aria-label={`Block @${request.user.username}`}
        >
          Block
        </button>
      </span>
    </li>
  );
}
