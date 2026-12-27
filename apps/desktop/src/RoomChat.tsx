import { useRef, type FormEvent } from 'react';
import { useDesktopRoomChatPermissions } from './useDesktopRoomChatPermissions';
import { useDesktopRoomChat } from './useDesktopRoomChat';
import { useDesktopRoomReactions } from './useDesktopRoomReactions';
import { useDesktopVisibleRoomMessages } from './useDesktopVisibleRoomMessages';
import { DesktopRoomMessageReactions } from './DesktopRoomMessageReactions';
import { DesktopRoomChatHistory } from './DesktopRoomChatHistory';
import { useDesktopRoomMessageMutations } from './useDesktopRoomMessageMutations';
import { useDesktopRoomMessageSearch } from './useDesktopRoomMessageSearch';
import { DesktopRoomMessageSearch } from './DesktopRoomMessageSearch';
import { DesktopRoomPendingMessages } from './DesktopRoomPendingMessages';
import { DesktopRoomTypingIndicator } from './DesktopRoomTypingIndicator';
import { useDesktopRoomChatTyping } from './use-desktop-room-chat-typing';
import { useDesktopRoomChatEventsStream } from './use-desktop-room-chat-events-stream';
import { useDesktopRoomMessageReply } from './useDesktopRoomMessageReply';
import { DesktopRoomMessageReplyComposerContext } from './DesktopRoomMessageReply';
import { DesktopRoomMessagePinButton, DesktopRoomMessagePinsPanel } from './DesktopRoomMessagePins';
import { useDesktopRoomMessagePins } from './useDesktopRoomMessagePins';
import { DesktopMessageAttachmentPicker } from './DesktopMessageAttachmentPicker';
import { useDesktopRoomChatSound } from './useDesktopRoomChatSound';
import { DesktopMessageEmojiPicker } from './DesktopMessageEmojiPicker';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../packages/contracts/room-messages';
import { useDesktopRoomMessageReadPosition } from './useDesktopRoomMessageReadPosition';
import { useDesktopRoomMessageReadCounts } from './useDesktopRoomMessageReadCounts';

export function RoomChat({ roomId, accountId, ownerId }: { roomId: string; accountId: string; ownerId: string }) {
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const permission = useDesktopRoomChatPermissions(roomId);
  const canSend = permission.permissions?.canSend === true;
  const chat = useDesktopRoomChat(roomId, accountId, canSend);
  const {
    messages,
    draft,
    setDraft,
    syncState,
    chatError,
    refreshing,
    queueing,
    loadingEarlier,
    canLoadEarlier,
    newMessages,
    messageListRef,
    hasInFlightRequest,
    count,
    refreshNow,
    loadEarlier,
    jumpToLatest,
    sendMessage,
    markAccessRevoked,
  } = chat;
  const search = useDesktopRoomMessageSearch({ roomId, accountId, disabled: syncState === 'unavailable' });
  const visibleMessageIds = useDesktopVisibleRoomMessages(roomId, messageListRef);
  useDesktopRoomMessageReadPosition(roomId, accountId, messages, syncState === 'ready', messageListRef);
  const readCounts = useDesktopRoomMessageReadCounts(roomId, accountId, messages, syncState !== 'unavailable');
  const reply = useDesktopRoomMessageReply({ accountId, roomId, messages });
  const isOwner = ownerId.toLowerCase() === accountId.toLowerCase();
  const pins = useDesktopRoomMessagePins({ roomId, accountId, enabled: syncState !== 'unavailable', isOwner });
  const reactions = useDesktopRoomReactions({
    roomId,
    messageIds: visibleMessageIds,
    enabled: syncState !== 'unavailable',
  });
  const mutations = useDesktopRoomMessageMutations({
    accountId,
    roomId,
    disabled: syncState === 'unavailable',
    canSend,
    canModerate: isOwner && permission.permissions?.canManage === true,
    onPermissionRefresh: permission.refresh,
    onMessageChanged: (message) => {
      chat.replaceMessage(message);
      void search.refreshActiveSearch();
    },
    onMessageDeleted: () => {
      void chat.refreshKnownMessages();
      void reactions.refreshReactions();
      void search.refreshActiveSearch();
    },
  });
  const typing = useDesktopRoomChatTyping({ roomId, disabled: syncState === 'unavailable' || !canSend });
  const sound = useDesktopRoomChatSound(roomId, accountId, messages);
  useDesktopRoomChatEventsStream({
    roomId,
    enabled: syncState !== 'unavailable',
    onMessagesChanged: handleMessagesChanged,
    onMessageMutated: refreshMessageState,
    onEventsConnected: () => { sound.clearPending(); refreshMessageState(); },
    keepBackgroundConnection: sound.enabled,
    onTypingEvent: typing.handleTypingEvent,
    onStreamStopped: () => { sound.clearPending(); typing.clearTypingUsers(); },
    onStreamRevoked: () => {
      typing.stopTyping();
      typing.clearTypingUsers();
      markAccessRevoked();
    },
  });

  function updateDraft(value: string) {
    setDraft(value);
    typing.handleDraftChange(value);
  }

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    typing.stopTyping();
    void sendMessage(event, reply.replyTo?.id).then((sent) => {
      if (sent) reply.cancelReply();
    });
  }

  function refreshMessageState() {
    void chat.refreshKnownMessages();
    void reactions.refreshReactions();
    void search.refreshActiveSearch();
    void pins.refresh();
  }

  function handleMessagesChanged() {
    if (syncState === 'ready') sound.markNew();
    refreshNow(sound.enabled && document.visibilityState === 'hidden');
    if (document.visibilityState === 'visible') void search.refreshActiveSearch();
  }

  return (
    <article className="room-chat-card" aria-labelledby="desktop-chat-title">
      <div className="chat-card-heading">
        <div>
          <h2 id="desktop-chat-title">Chat</h2>
        </div>
        <div className="chat-card-actions">
          <label className="field-label"><input type="checkbox" checked={sound.enabled}
            onChange={(event) => sound.changeEnabled(event.currentTarget.checked)} /> Background chat sounds</label>
          <span className={`chat-sync-state chat-sync-${syncState}`} role="status" aria-live="polite">
            {syncState === 'loading' ? 'Loading' : syncState === 'ready' ? 'Up to date' : syncState === 'catching-up' ? 'Catching up' : syncState === 'reconnecting' ? 'Reconnecting' : 'Unavailable'}
          </span>
          <button className="text-button" type="button" onClick={() => { refreshNow(); void reactions.refreshReactions(); }} disabled={refreshing}>{loadingEarlier ? 'Loading history…' : refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </div>
      </div>
      {chatError ? <p className="chat-error" role="alert">{chatError}</p> : null}
      {reactions.error ? <p className="chat-error" role="status">{reactions.error}</p> : null}
      <details className="desktop-room-chat-pins">
        <summary>Pinned messages{pins.pins.length ? ` · ${pins.pins.length}` : ''}</summary>
        <DesktopRoomMessagePinsPanel state={pins} isOwner={isOwner} accountId={accountId} />
      </details>
      <DesktopRoomPendingMessages
        items={chat.items}
        sendingIds={chat.sendingIds}
        storageMessage={chat.storageMessage}
        disabled={syncState === 'unavailable' || !canSend}
        onRetry={chat.retry}
        onRemove={chat.remove}
      />
      <DesktopRoomMessageSearch search={search} roomId={roomId} accountId={accountId} />
      <div className="chat-history-toolbar">
        {canLoadEarlier ? (
          <button className="text-button" type="button" onClick={() => void loadEarlier()} disabled={loadingEarlier || hasInFlightRequest}>
            {loadingEarlier ? 'Loading earlier…' : 'Load earlier messages'}
          </button>
        ) : <span className="chat-history-label">{messages.length ? 'Recent messages' : 'Start the conversation'}</span>}
        {newMessages ? <button className="text-button chat-jump-latest" type="button" onClick={jumpToLatest}>Jump to latest</button> : null}
      </div>
      <DesktopRoomChatHistory
        messages={messages}
        readCounts={readCounts}
        roomId={roomId}
        accountId={accountId}
        mutations={mutations}
        canReply={canSend && syncState !== 'unavailable'}
        onReply={reply.startReply}
        renderPinAction={(message) => <DesktopRoomMessagePinButton message={message} state={pins} isOwner={isOwner} />}
        syncState={syncState}
        listRef={messageListRef}
        renderReactions={(messageId, picker) => (
          <DesktopRoomMessageReactions
            messageId={messageId}
            reactions={reactions.reactionsByMessage[messageId] ?? []}
            pendingReactions={reactions.pendingReactions}
            disabled={syncState === 'unavailable'}
            loading={!Object.hasOwn(reactions.reactionsByMessage, messageId)}
            picker={picker}
            onToggle={(emoji) => void reactions.toggleReaction(messageId, emoji)}
          />
        )}
      />
      <DesktopRoomTypingIndicator users={typing.typingUsers} />
      {permission.permissions?.chatEnabled === false ? <p className="field-hint" role="status">The room owner has paused chat. Existing messages remain available.</p> : null}
      <form className="chat-compose-form" onSubmit={submitMessage}>
        {reply.replyTo ? (
          <DesktopRoomMessageReplyComposerContext target={reply.replyTo} onCancel={reply.cancelReply} />
        ) : null}
        <label className="sr-only" htmlFor={`desktop-chat-${roomId}`}>Message</label>
        <textarea
          ref={draftRef}
          id={`desktop-chat-${roomId}`}
          value={draft}
          onChange={(event) => updateDraft(event.currentTarget.value)}
          onBlur={typing.stopTyping}
          placeholder={canSend ? "Write a message…" : "Chat is unavailable"}
          maxLength={4_000}
          rows={3}
          disabled={syncState === 'unavailable' || !canSend}
        />
        <DesktopMessageEmojiPicker draft={draft} draftRef={draftRef}
          maxCodePoints={MAX_ROOM_MESSAGE_LENGTH}
          disabled={syncState === 'unavailable' || !canSend || queueing} onDraftChange={updateDraft} />
        <DesktopMessageAttachmentPicker
          inputId={`desktop-room-attachments-${roomId}`}
          items={chat.attachments.items}
          disabled={syncState === 'unavailable' || !canSend || queueing}
          uploading={chat.attachments.uploading}
          status={chat.attachments.status}
          onFilesSelected={chat.attachments.onFilesSelected}
          onRemove={chat.attachments.remove}
        />
        <p className="chat-mention-hint">Use @username to mention a room member.</p>
        <div className="chat-compose-footer">
          <span className={count > 2_000 ? 'chat-character-count chat-character-count-error' : 'chat-character-count'}>{count.toLocaleString()} / 2,000 · {chat.attachments.items.length}/5 files</span>
          <button className="primary-button" type="submit" disabled={queueing || syncState === 'unavailable' || !canSend}>
            {queueing ? chat.attachments.uploading ? 'Uploading…' : 'Queueing…' : 'Send message'}
          </button>
        </div>
      </form>
    </article>
  );
}
