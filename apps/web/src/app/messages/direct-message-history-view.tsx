'use client';

import type { RefObject } from 'react';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { formatDirectMessageTime } from './direct-message-format';

export function DirectMessageHistoryView({
  peerId,
  readOnly = false,
  messages,
  olderCursor,
  loading,
  loadingOlder,
  error,
  historyRef,
  onLoadOlder,
  onRetry,
}: {
  peerId: string;
  readOnly?: boolean;
  messages: readonly DirectMessage[];
  olderCursor: string | null;
  loading: boolean;
  loadingOlder: boolean;
  error: string;
  historyRef: RefObject<HTMLOListElement | null>;
  onLoadOlder(): void;
  onRetry(): void;
}) {
  return (
    <>
      {olderCursor ? (
        <button className="text-action direct-message-older" type="button" onClick={onLoadOlder} disabled={loadingOlder}>
          {loadingOlder ? 'Loading…' : 'Load older messages'}
        </button>
      ) : null}
      <ol ref={historyRef} className="direct-message-history" aria-live="polite" aria-busy={loading}>
        {loading ? <li className="direct-message-state">Loading conversation…</li> : null}
        {!loading && messages.length === 0 ? <li className="direct-message-state">{readOnly ? 'No messages in this conversation.' : 'No messages yet. Say hello.'}</li> : null}
        {messages.map((entry) => (
          <li className={`direct-message-bubble${entry.sender.userId === peerId ? '' : ' is-mine'}`} key={entry.id}>
            <div className="direct-message-meta">
              <strong>{entry.sender.userId === peerId ? entry.sender.displayName : 'You'}</strong>
              <time dateTime={entry.createdAt}>{formatDirectMessageTime(entry.createdAt)}</time>
            </div>
            <p>{entry.content}</p>
          </li>
        ))}
      </ol>
      {error ? (
        <div className="direct-message-error" role="alert">
          <span>{error}</span>
          <button className="text-action" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
    </>
  );
}
