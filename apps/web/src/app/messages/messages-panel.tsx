'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MessagesPanelView } from './messages-panel-view';
import { useConversationList } from './use-conversation-list';
import { useDirectMessageThread } from './use-direct-message-thread';
import { useBlockDirectMessagePeer } from './use-block-direct-message-peer';

export function MessagesPanel({ initialUserId = null }: { initialUserId?: string | null }) {
  const [feedback, setFeedback] = useState('');
  const conversationList = useConversationList(initialUserId, setFeedback);
  const thread = useDirectMessageThread({
    state: conversationList.state,
    selectedId: conversationList.selectedId,
    setSelectedId: conversationList.setSelectedId,
    setState: conversationList.setState,
    setFeedback,
    onRefreshConversations: conversationList.loadConversations,
  });
  const blockPeer = useBlockDirectMessagePeer({
    selectedConversation: conversationList.selectedConversation,
    setState: conversationList.setState,
    setFeedback,
    setConversations: conversationList.setConversations,
    setSelectedId: conversationList.setSelectedId,
    clearThreadMessages: thread.clearThreadMessages,
    loadConversations: conversationList.loadConversations,
  });

  if (conversationList.state === 'loading') return <p className="auth-status" role="status" aria-live="polite">Loading messages…</p>;
  if (conversationList.state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to use messages</h2>
        <p>Your private conversations are connected to your account.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent('/messages')}`}>Sign in</Link>
      </div>
    );
  }
  if (conversationList.state === 'unavailable') {
    return (
      <div className="auth-result" role="status">
        <h2>Messages are unavailable</h2>
        <p>{conversationList.loadError || 'Could not load conversations.'}</p>
        <button className="button-secondary" type="button" onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }

  return (
    <MessagesPanelView
      conversations={conversationList.conversations}
      selectedId={conversationList.selectedId}
      selectedConversation={conversationList.selectedConversation}
      messages={thread.messages}
      draft={thread.draft}
      olderCursor={thread.olderCursor}
      loadingMessages={thread.loadingMessages}
      loadingOlder={thread.loadingOlder}
      historyError={thread.historyError}
      sending={thread.sending}
      blocking={blockPeer.blocking}
      feedback={feedback}
      loadError={conversationList.loadError}
      conversationBusy={conversationList.conversationBusy}
      historyRef={thread.historyRef}
      onRefreshConversations={() => void conversationList.loadConversations()}
      onSelectConversation={(id) => { conversationList.setSelectedId(id); setFeedback(''); }}
      onBlockSelected={() => void blockPeer.blockSelectedUser()}
      onLoadOlder={() => void thread.loadOlder()}
      onDraftChange={thread.onDraftChange}
      onSendMessage={thread.sendMessage}
      onRetryHistory={thread.retryHistory}
    />
  );
}
