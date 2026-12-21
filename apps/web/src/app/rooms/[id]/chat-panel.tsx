'use client';

import { useMemo } from 'react';
import { ChatPanelView } from './room-chat-panel-view';
import { useRoomMessageReactions } from './use-room-message-reactions';
import { useRoomChatHistory } from './use-room-chat-history';
import { useRoomChatLiveUpdates } from './use-room-chat-live-updates';
import { useRoomChatSend } from './use-room-chat-send';
import { useRoomChatAttachmentDrafts } from './use-room-chat-attachment-drafts';
import { useRoomChatTyping } from './use-room-chat-typing';
import { useRoomChatMessageOutbox } from '../use-room-chat-message-outbox';
import { useRoomMessageActions } from './use-room-message-actions';
import { useRoomMessageSearch } from './use-room-message-search';
import { useRoomMessagePins } from './use-room-message-pins';

export function ChatPanel({ roomId, role }: { roomId: string; role: string }) {
  const history = useRoomChatHistory(roomId);
  const messageIds = useMemo(() => history.messages.map((item) => item.id), [history.messages]);
  const reactions = useRoomMessageReactions({
    roomId,
    messageIds,
    enabled: !history.signedOut && !history.accessRevoked,
  });
  const outbox = useRoomChatMessageOutbox({
    roomId,
    onMessageCreated: history.addSentMessage,
    refresh: history.refresh,
  });
  const typingDisabled = history.signedOut || outbox.signedOut || history.accessRevoked;
  const isOwner = role.toLowerCase() === 'owner';
  const pins = useRoomMessagePins({
    roomId,
    enabled: !history.signedOut && !outbox.signedOut && !history.accessRevoked,
    isOwner,
  });
  const search = useRoomMessageSearch(roomId, typingDisabled);
  const messageActions = useRoomMessageActions({
    roomId,
    currentAccountId: outbox.accountId,
    disabled: typingDisabled || !history.connected,
    onMessageUpdated: history.replaceMessage,
    onRequestError: history.handleRequestError,
  });
  const typing = useRoomChatTyping({ roomId, disabled: typingDisabled });
  const attachmentDrafts = useRoomChatAttachmentDrafts({
    roomId,
    disabled: typingDisabled,
    reportError: history.handleRequestError,
  });
  const streamState = useRoomChatLiveUpdates({
    roomId,
    refresh: history.refresh,
    refreshKnownMessages: history.refreshKnownMessages,
    refreshActiveSearch: search.refreshActiveSearch,
    refreshPins: pins.refresh,
    signedOut: history.signedOut || outbox.signedOut,
    accessRevoked: history.accessRevoked,
    markAccessRevoked: history.markAccessRevoked,
    handleReactionEvent: reactions.handleReactionEvent,
    handleTypingEvent: typing.handleTypingEvent,
  });
  const composer = useRoomChatSend({
    roomId,
    disabled: history.signedOut || outbox.signedOut || history.accessRevoked,
    hasAttachments: attachmentDrafts.items.length > 0,
    enqueue: outbox.enqueue,
    uploadAttachments: attachmentDrafts.uploadPending,
    clearAttachments: attachmentDrafts.clear,
    onRequestError: history.handleRequestError,
    onClearMessage: () => history.setMessage(''),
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

  return (
    <ChatPanelView
      roomId={roomId}
      search={search}
      pinsState={pins}
      currentAccountId={outbox.accountId}
      isOwner={isOwner}
      messages={history.messages}
      messageActions={messageActions}
      reactionsByMessage={reactions.reactionsByMessage}
      pendingReactions={reactions.pendingReactions}
      reactionError={reactions.error}
      reactionsDisabled={history.signedOut || outbox.signedOut || history.accessRevoked}
      draft={composer.draft}
      replyTarget={composer.replyTarget}
      olderCursor={history.olderCursor}
      loading={history.loading}
      loadingOlder={history.loadingOlder}
      sending={composer.sending}
      attachmentDrafts={attachmentDrafts.items}
      unreadCount={history.unreadCount}
      message={history.message || outbox.message}
      signedOut={history.signedOut || outbox.signedOut}
      accessRevoked={history.accessRevoked}
      connected={history.connected}
      streamState={streamState}
      typingUsers={typing.typingUsers}
      scrollRef={history.scrollRef}
      onLoadOlder={() => void history.loadOlder()}
      pendingMessages={outbox.items}
      pendingMessageIds={outbox.sendingIds}
      onScroll={history.onScroll}
      onJumpToLatest={history.jumpToLatest}
      onDraftChange={onDraftChange}
      onStartReply={composer.startReply}
      onCancelReply={composer.cancelReply}
      onDraftBlur={typing.stopTyping}
      onSendMessage={onSendMessage}
      onAttachmentFilesSelected={attachmentDrafts.addFiles}
      onRemoveAttachment={attachmentDrafts.removeFile}
      onRetryPending={outbox.retry}
      onRemovePending={outbox.remove}
      onRetry={() => void history.refresh()}
      onToggleReaction={(messageId, emoji) => reactions.toggleReaction(messageId, emoji)}
    />
  );
}
