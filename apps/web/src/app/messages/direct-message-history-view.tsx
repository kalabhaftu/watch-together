'use client';

import type { RefObject } from 'react';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import { DirectMessageMessageItem } from './direct-message-message-item';

type Mutations = ReturnType<typeof useDirectMessageMutations>;

export function DirectMessageHistoryView({
  peerId,
  peerDisplayName,
  readOnly = false,
  replyDisabled = false,
  messages,
  peerReadSequence,
  olderCursor,
  loading,
  loadingOlder,
  error,
  historyRef,
  mutations,
  onLoadOlder,
  onRetry,
  onReply,
}: {
  peerId: string;
  peerDisplayName: string;
  readOnly?: boolean;
  replyDisabled?: boolean;
  messages: readonly DirectMessage[];
  peerReadSequence: number | null;
  olderCursor: string | null;
  loading: boolean;
  loadingOlder: boolean;
  error: string;
  historyRef: RefObject<HTMLOListElement | null>;
  mutations: Mutations;
  onLoadOlder(): void;
  onRetry(): void;
  onReply(message: DirectMessage): void;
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
          <DirectMessageMessageItem
            key={entry.id}
            message={entry}
            peerId={peerId}
            peerDisplayName={peerDisplayName}
            peerReadSequence={peerReadSequence}
            readOnly={readOnly}
            replyDisabled={replyDisabled}
            mutations={mutations}
            onReply={onReply}
          />
        ))}
      </ol>
      {mutations.error ? <p className="direct-message-error" role="alert">{mutations.error}</p> : null}
      {error ? (
        <div className="direct-message-error" role="alert">
          <span>{error}</span>
          <button className="text-action" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
    </>
  );
}
