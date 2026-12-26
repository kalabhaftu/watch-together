'use client';

import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import { MessagesPanelView } from './messages-panel-view';
import { messageLoginLink } from './message-login-link';
import { useBlockDirectMessagePeer } from './use-block-direct-message-peer';
import { useConversationList } from './use-conversation-list';
import { useDirectMessageCompose } from './use-direct-message-compose';
import { useDirectMessageHistory } from './use-direct-message-history';
import { useDirectMessageEvents } from './use-direct-message-events';
import { useDirectMessageConversationListEvents } from './use-direct-message-conversation-list-events';
import { useDirectMessageOutbox } from './use-direct-message-outbox';
import { useDirectMessageSearch } from './use-direct-message-search';
import { useDirectMessageMutations } from './use-direct-message-mutations';
import { useDirectMessageTyping } from './use-direct-message-typing';
import { useDirectMessageReactions } from './use-direct-message-reactions';
import type { DirectMessageMessageChangeEvent } from '../../../../../packages/contracts/direct-messages';

export function MessagesPanel({ initialUserId = null }: { initialUserId?: string | null }) {
  const [feedback, setFeedback] = useState('');
  const conversationList = useConversationList(initialUserId, setFeedback);
  const history = useDirectMessageHistory({
    state: conversationList.state,
    selectedId: conversationList.selectedId,
    setSelectedId: conversationList.setSelectedId,
    setState: conversationList.setState,
    setFeedback,
    onHistoryRead: conversationList.markConversationRead,
  });
  const loadedMessagesRef = useRef(history.messages);
  loadedMessagesRef.current = history.messages;
  const outbox = useDirectMessageOutbox({
    conversationId: conversationList.selectedId,
    disabled: conversationList.selectedConversation?.peer.isDeleted ?? false,
    onMessageCreated: history.addMessage,
    refreshConversations: conversationList.loadConversations,
  });
  const composer = useDirectMessageCompose({
    conversationId: conversationList.selectedId,
    messages: history.messages,
    disabled:
      conversationList.state !== 'ready' ||
      outbox.signedOut ||
      history.loadingMessages ||
      (conversationList.selectedConversation?.peer.isDeleted ?? false),
    enqueue: outbox.enqueue,
    setFeedback,
  });
  const blockPeer = useBlockDirectMessagePeer({
    selectedConversation: conversationList.selectedConversation,
    setState: conversationList.setState,
    setFeedback,
    setConversations: conversationList.setConversations,
    setSelectedId: conversationList.setSelectedId,
    clearThreadMessages: history.clearMessages,
    loadConversations: conversationList.loadConversations,
  });
  const search = useDirectMessageSearch(
    conversationList.selectedId,
    conversationList.state !== 'ready' || outbox.signedOut || blockPeer.blocking,
  );
  const mutations = useDirectMessageMutations({
    conversationId: conversationList.selectedId,
    disabled:
      conversationList.state !== 'ready' ||
      outbox.signedOut ||
      history.loadingMessages ||
      blockPeer.blocking ||
      (conversationList.selectedConversation?.peer.isDeleted ?? false),
    replaceMessage: history.replaceMessage,
    refreshSearch: search.refreshActiveSearch,
    setState: conversationList.setState,
    setSelectedId: conversationList.setSelectedId,
  });
  const reactions = useDirectMessageReactions({
    conversationId: conversationList.selectedId,
    enabled: conversationList.state === 'ready' && !outbox.signedOut && !history.loadingMessages && !blockPeer.blocking,
    canReact: !(conversationList.selectedConversation?.peer.isDeleted ?? true),
    historyRef: history.historyRef,
    messages: history.messages,
    onMissingMessages: mutations.refreshChangedMessages,
  });
  const refreshConversationList = useCallback(() => {
    void conversationList.loadConversations(true);
  }, [conversationList.loadConversations]);
  const refreshSelectedConversation = useCallback(() => {
    history.refreshLatest();
    void search.refreshActiveSearch();
    reactions.invalidate();
  }, [history.refreshLatest, search.refreshActiveSearch, reactions.invalidate]);
  const refreshReadPosition = useCallback(() => {
    history.refreshLatest();
  }, [history.refreshLatest]);
  const refreshChangedMessage = useCallback(
    (event: DirectMessageMessageChangeEvent) => {
      if (event.conversationId !== conversationList.selectedId) return;
      reactions.invalidate(event.messageId ?? undefined);
      // A changed target also changes every loaded reply's derived preview.
      void mutations.refreshChangedMessages(loadedMessagesRef.current.map((message) => message.id));
    },
    [conversationList.selectedId, mutations.refreshChangedMessages, reactions.invalidate],
  );
  const refreshReactions = useCallback(() => reactions.invalidate(), [reactions.invalidate]);
  useDirectMessageConversationListEvents({
    enabled: conversationList.state === 'ready' && !outbox.signedOut && !blockPeer.blocking,
    onMessagesChanged: refreshConversationList,
  });
  const typing = useDirectMessageTyping({
    conversationId: conversationList.selectedId,
    disabled:
      conversationList.state !== 'ready' ||
      outbox.signedOut ||
      history.loadingMessages ||
      blockPeer.blocking ||
      (conversationList.selectedConversation?.peer.isDeleted ?? false),
  });
  useDirectMessageEvents({
    conversationId: conversationList.selectedId,
    disabled: conversationList.state !== 'ready' || outbox.signedOut || history.loadingMessages || blockPeer.blocking,
    onTyping: typing.handleTypingEvent,
    onMessagesChanged: refreshSelectedConversation,
    onReadPositionChanged: refreshReadPosition,
    onMessageChanged: refreshChangedMessage,
    onConnected: refreshReactions,
  });
  function onDraftChange(event: Parameters<typeof composer.onDraftChange>[0]) {
    const value = event.currentTarget.value;
    composer.onDraftChange(event);
    typing.handleDraftChange(value);
  }
  function onSendMessage(event: Parameters<typeof composer.sendMessage>[0]) {
    typing.stopTyping();
    return composer.sendMessage(event);
  }

  if (conversationList.state === 'loading')
    return (
      <p className="auth-status" role="status" aria-live="polite">
        Loading messages…
      </p>
    );
  if (conversationList.state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Private conversations</h2>
        <p>Sign in to message your friends.</p>
        <Link
          className="button-primary auth-action-link"
          href={messageLoginLink(conversationList.selectedConversation?.peer.id ?? initialUserId)}
        >
          Sign in
        </Link>
      </div>
    );
  }
  if (conversationList.state === 'unavailable') {
    return (
      <div className="auth-result" role="status">
        <h2>Messages are unavailable</h2>
        <p>{conversationList.loadError || 'Could not load conversations.'}</p>
        <button className="button-secondary" type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <MessagesPanelView
      conversations={conversationList.conversations}
      selectedId={conversationList.selectedId}
      selectedConversation={conversationList.selectedConversation}
      messages={history.messages}
      peerReadSequence={history.peerReadSequence}
      search={search}
      mutations={mutations}
      reactions={reactions}
      draft={composer.draft}
      replyTarget={composer.replyTarget}
      selectedAttachments={composer.selectedAttachments}
      olderCursor={history.olderCursor}
      loadingMessages={history.loadingMessages}
      loadingOlder={history.loadingOlder}
      historyError={history.historyError}
      queueing={composer.queueing}
      canCompose={!outbox.signedOut}
      blocking={blockPeer.blocking}
      feedback={feedback}
      loadError={conversationList.loadError}
      conversationBusy={conversationList.conversationBusy}
      historyRef={history.historyRef}
      pendingMessages={outbox.items}
      pendingMessageIds={outbox.sendingIds}
      outboxMessage={outbox.message}
      typingUser={typing.typingUser}
      onRefreshConversations={() => void conversationList.loadConversations()}
      onSelectConversation={(id) => {
        conversationList.setSelectedId(id);
        setFeedback('');
      }}
      onBlockSelected={() => void blockPeer.blockSelectedUser()}
      onLoadOlder={() => void history.loadOlder()}
      onDraftChange={onDraftChange}
      onFilesSelected={composer.onFilesSelected}
      onRemoveAttachment={composer.removeSelectedAttachment}
      onDraftBlur={typing.stopTyping}
      onStartReply={composer.startReply}
      onCancelReply={composer.cancelReply}
      onSendMessage={onSendMessage}
      onRetryHistory={history.retryHistory}
      onRetryPending={outbox.retry}
      onRemovePending={outbox.remove}
    />
  );
}
