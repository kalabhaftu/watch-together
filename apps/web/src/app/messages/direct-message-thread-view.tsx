'use client';

import Link from 'next/link';
import { useRef, type ChangeEventHandler, type FormEventHandler, type RefObject } from 'react';
import type {
  DirectMessage,
  DirectMessageSummary,
  DirectMessageTypingEvent,
} from '../../../../../packages/contracts/direct-messages';
import type { DirectMessageOutboxItem } from './direct-message-outbox';
import { DirectMessageComposer } from './direct-message-composer';
import { DirectMessageHistoryView } from './direct-message-history-view';
import { DirectMessageSearchPanel } from './direct-message-search-panel';
import { DirectMessagePendingList } from './direct-message-pending-list';
import { DirectMessageTypingIndicator } from './direct-message-typing-indicator';
import type { useDirectMessageSearch } from './use-direct-message-search';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import type { DirectMessageDraftAttachment } from './use-direct-message-compose';

export function DirectMessageThreadView({
  conversation,
  messages,
  peerReadSequence,
  search,
  mutations,
  draft,
  replyTarget,
  selectedAttachments,
  olderCursor,
  loading,
  loadingOlder,
  historyError,
  queueing,
  canCompose,
  blocking,
  historyRef,
  pendingMessages,
  pendingMessageIds,
  storageMessage,
  typingUser,
  feedback,
  loadError,
  onBlock,
  onLoadOlder,
  onDraftChange,
  onFilesSelected,
  onRemoveAttachment,
  onDraftBlur,
  onStartReply,
  onCancelReply,
  onSubmit,
  onRetryHistory,
  onRetryPending,
  onRemovePending,
}: {
  conversation: DirectMessageSummary;
  messages: readonly DirectMessage[];
  peerReadSequence: number | null;
  search: ReturnType<typeof useDirectMessageSearch>;
  mutations: ReturnType<typeof useDirectMessageMutations>;
  draft: string;
  replyTarget: DirectMessage | null;
  selectedAttachments: readonly DirectMessageDraftAttachment[];
  olderCursor: string | null;
  loading: boolean;
  loadingOlder: boolean;
  historyError: string;
  queueing: boolean;
  canCompose: boolean;
  blocking: boolean;
  historyRef: RefObject<HTMLOListElement | null>;
  pendingMessages: readonly DirectMessageOutboxItem[];
  pendingMessageIds: ReadonlySet<string>;
  storageMessage: string;
  typingUser: DirectMessageTypingEvent | null;
  feedback: string;
  loadError: string;
  onBlock(): void;
  onLoadOlder(): void;
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
  onDraftBlur(): void;
  onStartReply(message: DirectMessage): void;
  onCancelReply(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onRetryHistory(): void;
  onRetryPending(clientMessageId: string): void | Promise<void>;
  onRemovePending(clientMessageId: string): void | Promise<void>;
}) {
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const handleReply = (message: DirectMessage) => {
    onStartReply(message);
    draftRef.current?.focus();
  };

  return (
    <section className="direct-message-thread" aria-label={`Conversation with ${conversation.peer.displayName}`}>
      <header className="direct-message-thread-heading">
        <div>
          <h2>{conversation.peer.isDeleted ? 'Deleted account' : conversation.peer.displayName}</h2>
          {conversation.peer.isDeleted
            ? <p>This account was deleted. This conversation is read-only.</p>
            : <p>@{conversation.peer.username} · Private direct messages</p>}
        </div>
        {!conversation.peer.isDeleted ? (
          <button className="friend-row-action" type="button" onClick={onBlock} disabled={blocking || queueing} aria-label={`Block @${conversation.peer.username}`}>
            {blocking ? 'Blocking…' : 'Block'}
          </button>
        ) : null}
      </header>
      <DirectMessageSearchPanel search={search} peerId={conversation.peer.id} />
      <DirectMessageHistoryView
        peerId={conversation.peer.id}
        peerDisplayName={conversation.peer.displayName}
        readOnly={conversation.peer.isDeleted}
        replyDisabled={!canCompose || blocking || conversation.peer.isDeleted}
        messages={messages}
        peerReadSequence={peerReadSequence}
        olderCursor={olderCursor}
        loading={loading}
        loadingOlder={loadingOlder}
        error={historyError}
        historyRef={historyRef}
        mutations={mutations}
        onLoadOlder={onLoadOlder}
        onRetry={onRetryHistory}
        onReply={handleReply}
      />
      <DirectMessagePendingList
        items={pendingMessages}
        sendingIds={pendingMessageIds}
        storageMessage={storageMessage}
        readOnly={conversation.peer.isDeleted}
        onRetry={onRetryPending}
        onRemove={onRemovePending}
      />
      <DirectMessageTypingIndicator user={conversation.peer.isDeleted ? null : typingUser} />
      <DirectMessageComposer
        conversation={conversation}
        draft={draft}
        queueing={queueing}
        disabled={!canCompose || loading || conversation.peer.isDeleted}
        replyTarget={replyTarget}
        selectedAttachments={selectedAttachments}
        onDraftChange={onDraftChange}
        onFilesSelected={onFilesSelected}
        onRemoveAttachment={onRemoveAttachment}
        onDraftBlur={onDraftBlur}
        onSubmit={onSubmit}
        onCancelReply={onCancelReply}
        draftRef={draftRef}
      />
      {!canCompose && !conversation.peer.isDeleted ? (
        <p className="field-hint"><Link href={`/login?next=${encodeURIComponent('/messages')}`}>Sign in again</Link> to queue a message.</p>
      ) : null}
      {feedback ? <p className="friend-feedback" role="status" aria-live="polite">{feedback}</p> : null}
      {loadError ? <p className="friend-feedback" role="status">{loadError}</p> : null}
    </section>
  );
}
