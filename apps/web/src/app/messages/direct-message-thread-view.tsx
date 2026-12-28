'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, Cancel01Icon, UnavailableIcon } from '@hugeicons/core-free-icons';

import Link from 'next/link';
import { confirmBlock } from '../blocks/confirm-block';
import { messageLoginLink } from './message-login-link';
import { ProfileAvatar } from '../profile-photos/profile-avatar';
import { useState, useRef, type ChangeEventHandler, type FormEventHandler, type RefObject } from 'react';
import type {
  DirectMessage,
  DirectMessageSummary,
  DirectMessageTypingEvent,
} from '../../../../../packages/contracts/direct-messages';
import type { DirectMessageOutboxItem } from './direct-message-outbox';
import { DirectMessageComposer } from './direct-message-composer';
import { DirectMessageHistoryView } from './direct-message-history-view';
import { DirectMessagePinsPanel } from './direct-message-pins-panel';
import { useDirectMessagePins } from './use-direct-message-pins';
import { DirectMessageSearchPanel } from './direct-message-search-panel';
import { DirectMessagePendingList } from './direct-message-pending-list';
import { DirectMessageTypingIndicator } from './direct-message-typing-indicator';
import type { useDirectMessageSearch } from './use-direct-message-search';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import type { useDirectMessageReactions } from './use-direct-message-reactions';
import type { DirectMessageDraftAttachment } from './use-direct-message-compose';
import { DirectCallStartControls } from '@/lib/direct-calls/direct-call-start-controls';

export function DirectMessageThreadView({
  conversation,
  messages,
  peerReadSequence,
  search,
  mutations,
  reactions,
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
  reactions: ReturnType<typeof useDirectMessageReactions>;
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
  onDraftChange(value: string): void;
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
  const [searchPeer, setSearchPeer] = useState<string | null>(null);
  const pinsEnabled = canCompose && !blocking && !loading && !conversation.peer.isDeleted;
  const pins = useDirectMessagePins({ conversationId: conversation.id, peerId: conversation.peer.id, enabled: pinsEnabled, messages });
  const searchOpen = searchPeer === conversation.id;
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const handleReply = (message: DirectMessage) => {
    onStartReply(message);
    draftRef.current?.focus();
  };

  return (
    <section className="direct-message-thread" aria-label={`Conversation with ${conversation.peer.displayName}`}>
      <header className="direct-message-thread-heading">
        {!conversation.peer.isDeleted && (
          <ProfileAvatar
            userId={conversation.peer.id}
            initials={Array.from(conversation.peer.displayName.trim())[0]?.toUpperCase() ?? 'W'}
            className="friend-avatar"
          />
        )}
        <div className="dm-peer">
          <h2>{conversation.peer.isDeleted ? 'Deleted account' : conversation.peer.displayName}</h2>
          <p>{conversation.peer.isDeleted ? 'Read-only conversation' : '@' + conversation.peer.username}</p>
        </div>
        {!conversation.peer.isDeleted && <DirectCallStartControls conversationId={conversation.id} disabled={!canCompose || blocking || queueing} />}
        <button
          className="dm-icon"
          type="button"
          aria-expanded={searchOpen}
          aria-label={searchOpen ? 'Close search' : 'Search messages'}
          title="Search messages"
          onClick={() => setSearchPeer(searchOpen ? null : conversation.id)}
        >
          <HugeiconsIcon icon={searchOpen ? Cancel01Icon : Search01Icon} size={19} aria-hidden />
        </button>
        {!conversation.peer.isDeleted && (
          <button
            className="dm-icon"
            type="button"
            title="Block user"
            aria-label={'Block @' + conversation.peer.username}
            disabled={blocking || queueing}
            onClick={() => {
              void confirmBlock(conversation.peer.username).then(confirmed => { if (confirmed) onBlock(); });
            }}
          >
            <HugeiconsIcon icon={UnavailableIcon} size={18} aria-hidden />
          </button>
        )}
      </header>
      {searchOpen && <DirectMessageSearchPanel search={search} peerId={conversation.peer.id} />}
      {pinsEnabled && <DirectMessagePinsPanel key={conversation.id} pins={pins} />}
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
        reactions={reactions}
        pins={pins}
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
      {!conversation.peer.isDeleted && (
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
      )}
      {!canCompose && !conversation.peer.isDeleted ? (
        <p className="field-hint">
          <Link href={messageLoginLink(conversation.peer.id)}>Sign in again</Link> to send a message.
        </p>
      ) : null}
      <p className="friend-feedback" role="status" aria-live="polite">
        {feedback}
      </p>
      {loadError ? (
        <p className="friend-feedback" role="status">
          {loadError}
        </p>
      ) : null}
    </section>
  );
}
