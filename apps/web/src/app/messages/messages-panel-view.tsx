'use client';

import { ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useLayoutEffect, useRef, type ChangeEventHandler, type FormEventHandler, type RefObject } from 'react';
import type {
  DirectMessage,
  DirectMessageSummary,
  DirectMessageTypingEvent,
} from '../../../../../packages/contracts/direct-messages';
import type { DirectMessageOutboxItem } from './direct-message-outbox';
import type { useDirectMessageSearch } from './use-direct-message-search';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import type { useDirectMessageReactions } from './use-direct-message-reactions';
import type { DirectMessageDraftAttachment } from './use-direct-message-compose';
import { DirectMessageConversationList } from './direct-message-conversation-list';
import { DirectMessageThreadView } from './direct-message-thread-view';

export function MessagesPanelView({
  conversations,
  selectedId,
  selectedConversation,
  messages,
  peerReadSequence,
  search,
  mutations,
  reactions,
  draft,
  replyTarget,
  selectedAttachments,
  olderCursor,
  loadingMessages,
  loadingOlder,
  historyError,
  queueing,
  canCompose,
  blocking,
  feedback,
  loadError,
  conversationBusy,
  historyRef,
  pendingMessages,
  pendingMessageIds,
  outboxMessage,
  typingUser,
  onRefreshConversations,
  onSelectConversation,
  onBlockSelected,
  onLoadOlder,
  onDraftChange,
  onFilesSelected,
  onRemoveAttachment,
  onDraftBlur,
  onStartReply,
  onCancelReply,
  onSendMessage,
  onRetryHistory,
  onRetryPending,
  onRemovePending,
}: {
  conversations: DirectMessageSummary[];
  selectedId: string | null;
  selectedConversation: DirectMessageSummary | null;
  messages: DirectMessage[];
  peerReadSequence: number | null;
  search: ReturnType<typeof useDirectMessageSearch>;
  mutations: ReturnType<typeof useDirectMessageMutations>;
  reactions: ReturnType<typeof useDirectMessageReactions>;
  draft: string;
  replyTarget: DirectMessage | null;
  selectedAttachments: readonly DirectMessageDraftAttachment[];
  olderCursor: string | null;
  loadingMessages: boolean;
  loadingOlder: boolean;
  historyError: string;
  queueing: boolean;
  canCompose: boolean;
  blocking: boolean;
  feedback: string;
  loadError: string;
  conversationBusy: boolean;
  historyRef: RefObject<HTMLOListElement | null>;
  pendingMessages: readonly DirectMessageOutboxItem[];
  pendingMessageIds: ReadonlySet<string>;
  outboxMessage: string;
  typingUser: DirectMessageTypingEvent | null;
  onRefreshConversations(): void;
  onSelectConversation(id: string | null): void;
  onBlockSelected(): void;
  onLoadOlder(): void;
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
  onDraftBlur(): void;
  onStartReply(message: DirectMessage): void;
  onCancelReply(): void;
  onSendMessage: FormEventHandler<HTMLFormElement>;
  onRetryHistory(): void;
  onRetryPending(clientMessageId: string): void | Promise<void>;
  onRemovePending(clientMessageId: string): void | Promise<void>;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const threadId = selectedConversation?.id;

  useLayoutEffect(() => {
    if (threadId) {
      if (back.current?.getClientRects().length) {
        opener.current =
          panel.current?.querySelector<HTMLButtonElement>('.direct-message-conversation.is-selected') ?? null;
        back.current.focus();
      }
    } else if (opener.current) {
      const target = opener.current.isConnected
        ? opener.current
        : panel.current?.querySelector<HTMLButtonElement>('.direct-message-heading button');
      target?.focus();
      opener.current = null;
    }
  }, [threadId]);

  return (
    <div ref={panel} className="direct-messages-panel" data-thread-open={!!threadId} data-empty={!conversations.length}>
      <DirectMessageConversationList
        conversations={conversations}
        selectedId={selectedId}
        busy={conversationBusy}
        onRefresh={onRefreshConversations}
        onSelect={onSelectConversation}
      />
      {selectedConversation && (
        <button ref={back} className="direct-message-back" type="button" onClick={() => onSelectConversation(null)}>
          <HugeiconsIcon icon={ArrowLeft01Icon} size={20} aria-hidden />
          Conversations
        </button>
      )}
      {selectedConversation ? (
        <DirectMessageThreadView
          conversation={selectedConversation}
          messages={messages}
          peerReadSequence={peerReadSequence}
          search={search}
          mutations={mutations}
          reactions={reactions}
          draft={draft}
          replyTarget={replyTarget}
          selectedAttachments={selectedAttachments}
          olderCursor={olderCursor}
          loading={loadingMessages}
          loadingOlder={loadingOlder}
          historyError={historyError}
          queueing={queueing}
          canCompose={canCompose}
          blocking={blocking}
          historyRef={historyRef}
          pendingMessages={pendingMessages}
          pendingMessageIds={pendingMessageIds}
          storageMessage={outboxMessage}
          typingUser={typingUser}
          feedback={feedback}
          loadError={loadError}
          onBlock={onBlockSelected}
          onLoadOlder={onLoadOlder}
          onDraftChange={onDraftChange}
          onFilesSelected={onFilesSelected}
          onRemoveAttachment={onRemoveAttachment}
          onDraftBlur={onDraftBlur}
          onStartReply={onStartReply}
          onCancelReply={onCancelReply}
          onSubmit={onSendMessage}
          onRetryHistory={onRetryHistory}
          onRetryPending={onRetryPending}
          onRemovePending={onRemovePending}
        />
      ) : (
        <div className="direct-message-inbox-status">
          {conversationBusy ? (
            <p role="status">Opening conversation…</p>
          ) : conversations.length ? (
            <p className="direct-message-select-prompt">Choose a conversation</p>
          ) : null}
          {outboxMessage ? (
            <p className="friend-feedback" role="status">
              {outboxMessage}
            </p>
          ) : null}
          {feedback ? (
            <p className="friend-feedback" role="status" aria-live="polite">
              {feedback}
            </p>
          ) : null}
          {loadError ? (
            <p className="friend-feedback" role="status">
              {loadError}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
