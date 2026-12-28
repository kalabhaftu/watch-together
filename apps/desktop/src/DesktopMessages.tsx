import { DesktopDirectThread } from './DesktopDirectThread';
import { DesktopMessageSidebar } from './DesktopMessageSidebar';
import { useDesktopMessages } from './useDesktopMessages';

export function DesktopMessages({ accountId }: { accountId: string }) {
  const messages = useDesktopMessages(accountId);

  if (messages.state === 'loading') {
    return <p className="loading-inline" role="status">Loading friends and conversations…</p>;
  }
  if (messages.state === 'unavailable') {
    return (
      <div className="desktop-messages-unavailable" role="status">
        <h2>Messages are unavailable</h2>
        <p>{messages.workspaceError}</p>
        <button className="secondary-button" type="button" onClick={() => void messages.loadWorkspace()}>Try again</button>
      </div>
    );
  }

  return (
    <div className="desktop-messages">
      <DesktopMessageSidebar
        accountId={accountId}
        friends={messages.friends}
        conversations={messages.conversations}
        blocks={messages.blocks}
        selectedId={messages.selectedId}
        friendId={messages.friendId}
        refreshing={messages.refreshing}
        starting={messages.starting}
        workspaceError={messages.workspaceError}
        blockFeedback={messages.blockFeedback}
        blockActionId={messages.blockActionId}
        onRefresh={() => void messages.loadWorkspace(true)}
        onStartConversation={(event) => void messages.startConversation(event)}
        onFriendChange={messages.setFriendId}
        onBlockFriend={(friend) => void messages.blockAccount(friend)}
        onSelectConversation={(conversationId) => {
          messages.setSelectedId(conversationId);
        }}
        onUnblock={(account) => void messages.unblockAccount(account)}
      />

      <DesktopDirectThread
        conversation={messages.selectedConversation}
        accountId={accountId}
        messages={messages.messages}
        peerReadSequence={messages.peerReadSequence}
        mutations={messages.mutations}
        reactions={messages.reactions}
        pins={messages.pins}
        search={messages.search}
        pendingMessages={messages.pendingMessages}
        sendingMessageIds={messages.sendingMessageIds}
        outboxMessage={messages.outboxMessage}
        typingUser={messages.typingUser}
        draft={messages.draft}
        attachments={messages.attachments}
        replyTarget={messages.replyTarget}
        replyUnavailable={messages.replyUnavailable}
        replyUnavailableMessage={messages.replyUnavailableMessage}
        feedback={messages.threadFeedback}
        loadingMessages={messages.loadingMessages}
        loadingOlder={messages.loadingOlder}
        historyUnavailable={messages.historyUnavailable}
        olderCursor={messages.olderCursor}
        newMessages={messages.newMessages}
        syncing={messages.syncing}
        lastUpdated={messages.lastUpdated}
        sending={messages.sending}
        blockActionId={messages.blockActionId}
        messageListRef={messages.messageListRef}
        onRetryHistory={() => messages.setThreadReload((value) => value + 1)}
        onLoadOlder={() => void messages.loadOlder()}
        onJumpToLatest={() => {
          const element = messages.messageListRef.current;
          if (element) element.scrollTop = element.scrollHeight;
          messages.setNewMessages(false);
        }}
        onDraftChange={(value) => messages.setDraft(Array.from(value).slice(0, 2_000).join(''))}
        onReplyTo={messages.chooseReply}
        onClearReply={messages.clearReply}
        onDraftBlur={messages.stopTyping}
        onSend={(event) => void messages.sendMessage(event)}
        onRetryPending={(messageId) => void messages.retryPendingMessage(messageId)}
        onRemovePending={(messageId) => void messages.removePendingMessage(messageId)}
        onBlock={(account) => void messages.blockAccount(account)}
      />
    </div>
  );
}
