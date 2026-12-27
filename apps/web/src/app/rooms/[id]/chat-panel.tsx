'use client';

import type { RoomMember } from '../../room-contracts';
import { useCallback, useMemo } from 'react';
import { ChatPanelView } from './room-chat-panel-view';
import { useRoomMessageReactions } from './use-room-message-reactions';
import { useRoomChatHistory } from './use-room-chat-history';
import { useRoomChatLiveUpdates } from './use-room-chat-live-updates';
import { useRoomChatSound, useRoomChatSoundPreference } from './use-room-chat-sound';
import { useRoomChatSend } from './use-room-chat-send';
import { useRoomChatAttachmentDrafts } from './use-room-chat-attachment-drafts';
import { useRoomChatTyping } from './use-room-chat-typing';
import { useRoomChatMessageOutbox } from '../use-room-chat-message-outbox';
import { useRoomMessageActions } from './use-room-message-actions';
import { useRoomMessageSearch } from './use-room-message-search';
import { useRoomMessagePins } from './use-room-message-pins';
import { useRoomChatPermissions } from './use-room-chat-permissions';
import { useRoomMessagePlaybackTimes } from './use-room-message-playback-times';
import { useRoomPlaybackActivity } from './use-room-playback-activity';
import { useRoomChatAttention } from './use-room-chat-attention';
import { useRoomMessageReadPosition } from './use-room-message-read-position';
import { useRoomMessageReadCounts } from './use-room-message-read-counts';
import { useRoomConversationVisible } from './use-room-conversation-visible';

export function ChatPanel({ roomId, role, playbackAvailable, mentionMembers, viewingChat, onUnreadCountChange }: {
  roomId: string; role: string; playbackAvailable: boolean; mentionMembers: RoomMember[];
  viewingChat: boolean; onUnreadCountChange(count: number): void;
}) {
  const { permissions, unavailable: permissionsUnavailable, refresh: refreshPermissions, onPermissionDenied } = useRoomChatPermissions(roomId, role);
  const canSend = permissions?.canSend === true;
  const history = useRoomChatHistory(roomId);
  const messageIds = useMemo(() => history.messages.map((item) => item.id), [history.messages]);
  const playbackTimes = useRoomMessagePlaybackTimes(roomId, messageIds, !history.signedOut && !history.accessRevoked);
  const oldestChatTime = useMemo(() => history.messages.length
    ? history.messages.reduce((oldest, message) => Math.min(oldest, Date.parse(message.createdAt)), Infinity)
    : null, [history.messages]);
  const chatHistoryExhausted = !history.loading && history.olderCursor === null;
  const activity = useRoomPlaybackActivity(
    roomId, !history.signedOut && !history.accessRevoked, oldestChatTime, chatHistoryExhausted, history.scrollRef,
  );
  const reactions = useRoomMessageReactions({
    roomId,
    messageIds,
    enabled: !history.signedOut && !history.accessRevoked,
  });
  const outbox = useRoomChatMessageOutbox({
    roomId,
    sendingAllowed: canSend,
    onPermissionDenied,
    onMessageCreated: history.addSentMessage,
    refresh: history.refresh,
  });
  const typingDisabled = history.signedOut || outbox.signedOut || history.accessRevoked;
  const readCounts = useRoomMessageReadCounts(roomId, history.messages, outbox.accountId, !typingDisabled);
  const isOwner = role.toLowerCase() === 'owner';
  const pins = useRoomMessagePins({
    roomId,
    enabled: !history.signedOut && !outbox.signedOut && !history.accessRevoked,
    isOwner,
  });
  const onMessageUpdated = useCallback((message: Parameters<typeof history.replaceMessage>[0]) => {
    history.replaceMessage(message);
    void history.refreshKnownMessages();
    void pins.refresh();
  }, [history.replaceMessage, history.refreshKnownMessages, pins.refresh]);
  const search = useRoomMessageSearch(roomId, typingDisabled);
  const messageActions = useRoomMessageActions({
    roomId,
    currentAccountId: outbox.accountId,
    disabled: typingDisabled || !history.connected,
    canEditMessages: canSend,
    canModerate: isOwner && permissions?.canManage === true,
    onPermissionDenied,
    onMessageUpdated,
    onRequestError: history.handleRequestError,
  });
  const typing = useRoomChatTyping({ roomId, disabled: typingDisabled || !canSend });
  const sound = useRoomChatSoundPreference();
  const attachmentDrafts = useRoomChatAttachmentDrafts({
    roomId,
    disabled: typingDisabled || !canSend,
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
    keepBackgroundConnection: sound.enabled,
  });
  const conversationVisible = useRoomConversationVisible();
  useRoomChatSound(roomId, history.messages, outbox.accountId, streamState === 'live', sound, viewingChat && conversationVisible);
  useRoomChatAttention(roomId, history.messages, outbox.accountId, history.loading, viewingChat && conversationVisible, onUnreadCountChange);
  useRoomMessageReadPosition(roomId, outbox.accountId, history.messages,
    viewingChat && conversationVisible && !history.loading && !history.signedOut && !history.accessRevoked && !outbox.signedOut, history.scrollRef);
  const composer = useRoomChatSend({
    roomId,
    disabled: history.signedOut || outbox.signedOut || history.accessRevoked || !canSend,
    hasAttachments: attachmentDrafts.items.length > 0,
    playbackAvailable,
    enqueue: outbox.enqueue,
    uploadAttachments: attachmentDrafts.uploadPending,
    clearAttachments: attachmentDrafts.clear,
    onRequestError: history.handleRequestError,
    onClearMessage: () => history.setMessage(''),
  });
  function onDraftChange(value: string) {
    composer.onDraftChange(value);
    typing.handleDraftChange(value);
  }

  function onSendMessage(event: Parameters<typeof composer.sendMessage>[0]) {
    typing.stopTyping();
    return composer.sendMessage(event);
  }

  return (
    <ChatPanelView
      sound={sound}
      mentionMembers={mentionMembers}
      roomId={roomId}
      search={search}
      pinsState={pins}
      currentAccountId={outbox.accountId}
      isOwner={isOwner}
      canSend={canSend}
      permissionsLoaded={permissions !== null}
      permissionsUnavailable={permissionsUnavailable}
      onRetryPermissions={() => void refreshPermissions()}
      messages={history.messages}
      readCounts={readCounts}
      messageActions={messageActions}
      reactionsByMessage={reactions.reactionsByMessage}
      pendingReactions={reactions.pendingReactions}
      reactionError={reactions.error}
      reactionsDisabled={history.signedOut || outbox.signedOut || history.accessRevoked}
      draft={composer.draft}
      playbackTimes={playbackTimes}
      activity={activity}
      chatHistoryExhausted={chatHistoryExhausted}
      playbackAvailable={playbackAvailable}
      includePlaybackTime={composer.includePlaybackTime}
      onIncludePlaybackTimeChange={composer.setIncludePlaybackTime}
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
