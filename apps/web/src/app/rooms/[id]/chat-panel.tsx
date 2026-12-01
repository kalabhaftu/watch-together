'use client';

import { useMemo } from 'react';
import { ChatPanelView } from './room-chat-panel-view';
import { useRoomMessageReactions } from './use-room-message-reactions';
import { useRoomChatHistory } from './use-room-chat-history';
import { useRoomChatLiveUpdates } from './use-room-chat-live-updates';
import { useRoomChatSend } from './use-room-chat-send';

export function ChatPanel({ roomId }: { roomId: string }) {
  const history = useRoomChatHistory(roomId);
  const messageIds = useMemo(() => history.messages.map((item) => item.id), [history.messages]);
  const reactions = useRoomMessageReactions({
    roomId,
    messageIds,
    enabled: !history.signedOut && !history.accessRevoked,
  });
  const streamState = useRoomChatLiveUpdates({
    roomId,
    refresh: history.refresh,
    signedOut: history.signedOut,
    accessRevoked: history.accessRevoked,
    markAccessRevoked: history.markAccessRevoked,
    handleReactionEvent: reactions.handleReactionEvent,
  });
  const composer = useRoomChatSend({
    roomId,
    disabled: history.signedOut || history.accessRevoked,
    onMessageCreated: history.addSentMessage,
    onRequestError: history.handleRequestError,
    onClearMessage: () => history.setMessage(''),
    refresh: history.refresh,
  });

  return (
    <ChatPanelView
      roomId={roomId}
      messages={history.messages}
      reactionsByMessage={reactions.reactionsByMessage}
      pendingReactions={reactions.pendingReactions}
      reactionError={reactions.error}
      reactionsDisabled={history.signedOut || history.accessRevoked}
      draft={composer.draft}
      olderCursor={history.olderCursor}
      loading={history.loading}
      loadingOlder={history.loadingOlder}
      sending={composer.sending}
      unreadCount={history.unreadCount}
      message={history.message}
      signedOut={history.signedOut}
      accessRevoked={history.accessRevoked}
      connected={history.connected}
      streamState={streamState}
      scrollRef={history.scrollRef}
      onLoadOlder={() => void history.loadOlder()}
      onScroll={history.onScroll}
      onJumpToLatest={history.jumpToLatest}
      onDraftChange={composer.onDraftChange}
      onSendMessage={composer.sendMessage}
      onRetry={() => void history.refresh()}
      onToggleReaction={(messageId, emoji) => reactions.toggleReaction(messageId, emoji)}
    />
  );
}
