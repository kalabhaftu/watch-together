'use client';

import type { RefObject } from 'react';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import type { useDirectMessageReactions } from './use-direct-message-reactions';
import type { useDirectMessagePins } from './use-direct-message-pins';
import { MAX_DIRECT_MESSAGE_PINS } from '../../../../../packages/contracts/direct-message-pins';
import { DirectMessageMessageItem } from './direct-message-message-item';
import { VirtualizedMessageList } from '../virtualized-message-list';

type Mutations = ReturnType<typeof useDirectMessageMutations>;

function directMessageKey(item: DirectMessage): string {
  return item.id;
}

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
  reactions,
  pins,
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
  reactions: ReturnType<typeof useDirectMessageReactions>;
  pins: ReturnType<typeof useDirectMessagePins>;
  onLoadOlder(): void;
  onRetry(): void;
  onReply(message: DirectMessage): void;
}) {
  return (
    <>
      {olderCursor ? (
        <button
          className="text-action direct-message-older"
          type="button"
          onClick={onLoadOlder}
          disabled={loadingOlder}
        >
          {loadingOlder ? 'Loading…' : 'Load older messages'}
        </button>
      ) : null}
      {loading ? (
        <p className="direct-message-state" role="status">
          Loading conversation…
        </p>
      ) : null}
      {!loading && messages.length === 0 ? (
        <p className="direct-message-state">
          {readOnly ? 'No messages in this conversation.' : 'Send the first message.'}
        </p>
      ) : null}
      <VirtualizedMessageList
        items={messages}
        scrollElementRef={historyRef}
        listRef={historyRef}
        className="direct-message-history"
        estimatedRowHeight={72}
        scrollMargin={0}
        getItemKey={directMessageKey}
        getItemClassName={(entry) => `direct-message-virtual-row${entry.sender.userId !== peerId ? ' is-mine' : ''}`}
        ariaLabel="Conversation messages"
        ariaLive="polite"
        ariaBusy={loading}
        renderItem={(entry) => {
          const pinned = pins.pins.some((pin) => pin.message.id === entry.id);
          return (
          <DirectMessageMessageItem
            message={entry}
            peerId={peerId}
            peerDisplayName={peerDisplayName}
            peerReadSequence={peerReadSequence}
            readOnly={readOnly}
            replyDisabled={replyDisabled}
            mutations={mutations}
            reactionGroup={reactions.groups.get(entry.id)}
            reactionPending={reactions.pending.has(entry.id)}
            onToggleReaction={reactions.toggle}
            pinAction={!readOnly && !replyDisabled && !entry.deletedAt ? {
              pinned,
              disabled: !pins.loaded || Boolean(pins.pending) || (!pinned && pins.pins.length >= MAX_DIRECT_MESSAGE_PINS),
              onToggle: () => { void pins.toggle(entry, !pinned); },
            } : undefined}
            onReply={onReply}
          />
          );
        }}
      />
      {mutations.error ? (
        <p className="direct-message-error" role="alert">
          {mutations.error}
        </p>
      ) : null}
      {reactions.error ? (
        <div className="direct-message-error" role="alert">
          <span>{reactions.error}</span>
          <button className="text-action" type="button" onClick={() => reactions.invalidate()}>Try again</button>
        </div>
      ) : null}
      {error ? (
        <div className="direct-message-error" role="alert">
          <span>{error}</span>
          <button className="text-action" type="button" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : null}
    </>
  );
}
