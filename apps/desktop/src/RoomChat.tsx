import { useDesktopRoomChat, type RoomMessage } from './useDesktopRoomChat';
import { useDesktopRoomReactions } from './useDesktopRoomReactions';
import { useDesktopVisibleRoomMessages } from './useDesktopVisibleRoomMessages';
import { DesktopRoomMessageReactions } from './DesktopRoomMessageReactions';

function messageTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(parsed);
}

export function RoomChat({ roomId }: { roomId: string }) {
  const {
    messages,
    draft,
    setDraft,
    syncState,
    chatError,
    refreshing,
    sending,
    loadingEarlier,
    canLoadEarlier,
    newMessages,
    lastUpdated,
    messageListRef,
    hasInFlightRequest,
    count,
    isValidDraft,
    refreshNow,
    loadEarlier,
    jumpToLatest,
    sendMessage,
  } = useDesktopRoomChat(roomId);
  const visibleMessageIds = useDesktopVisibleRoomMessages(roomId, messageListRef);
  const reactions = useDesktopRoomReactions({
    roomId,
    messageIds: visibleMessageIds,
    enabled: syncState !== 'unavailable',
  });

  return (
    <article className="room-chat-card" aria-labelledby="desktop-chat-title">
      <div className="chat-card-heading">
        <div>
          <p className="eyebrow">Room conversation</p>
          <h2 id="desktop-chat-title">Chat</h2>
        </div>
        <div className="chat-card-actions">
          <span className={`chat-sync-state chat-sync-${syncState}`} role="status" aria-live="polite">
            {syncState === 'loading' ? 'Loading' : syncState === 'ready' ? 'Up to date' : syncState === 'catching-up' ? 'Catching up' : syncState === 'reconnecting' ? 'Reconnecting' : 'Unavailable'}
          </span>
          <button className="text-button" type="button" onClick={() => { refreshNow(); void reactions.refreshReactions(); }} disabled={refreshing}>{loadingEarlier ? 'Loading history…' : refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </div>
      </div>
      <p className="chat-refresh-hint">
        Plain text only · refreshes every 15 seconds while this room is visible{lastUpdated ? ` · updated ${messageTime(lastUpdated)}` : ''}
      </p>
      {chatError ? <p className="chat-error" role="alert">{chatError}</p> : null}
      {reactions.error ? <p className="chat-error" role="status">{reactions.error}</p> : null}
      <div className="chat-history-toolbar">
        {canLoadEarlier ? (
          <button className="text-button" type="button" onClick={() => void loadEarlier()} disabled={loadingEarlier || hasInFlightRequest}>
            {loadingEarlier ? 'Loading earlier…' : 'Load earlier messages'}
          </button>
        ) : <span className="chat-history-label">{messages.length ? 'Recent messages' : 'Start the conversation'}</span>}
        {newMessages ? <button className="text-button chat-jump-latest" type="button" onClick={jumpToLatest}>Jump to latest</button> : null}
      </div>
      <div className="chat-message-list" ref={messageListRef} role="log" aria-live="polite" aria-relevant="additions" aria-label="Room messages">
        {messages.length ? messages.map((message: RoomMessage) => (
          <div className="chat-message" data-reaction-message-id={message.id} key={message.sequence}>
            <span className="chat-avatar" aria-hidden="true">{message.sender.displayName.slice(0, 1).toUpperCase()}</span>
            <div className="chat-message-content">
              <div className="chat-message-meta">
                <strong>{message.sender.displayName}</strong>
                <span>@{message.sender.username}</span>
                <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
              </div>
              <p>{message.content}</p>
              <DesktopRoomMessageReactions
                messageId={message.id}
                reactions={reactions.reactionsByMessage[message.id] ?? []}
                pendingReactions={reactions.pendingReactions}
                disabled={syncState === 'unavailable'}
                loading={!Object.hasOwn(reactions.reactionsByMessage, message.id)}
                onToggle={(emoji) => void reactions.toggleReaction(message.id, emoji)}
              />
            </div>
          </div>
        )) : (
          <p className="chat-empty" role="status">{syncState === 'loading' ? 'Loading recent messages…' : 'No messages yet. Say hello to your room.'}</p>
        )}
      </div>
      <form className="chat-compose-form" onSubmit={(event) => void sendMessage(event)}>
        <label className="sr-only" htmlFor={`desktop-chat-${roomId}`}>Message</label>
        <textarea
          id={`desktop-chat-${roomId}`}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          placeholder="Write a message…"
          maxLength={4_000}
          rows={3}
          disabled={syncState === 'unavailable'}
        />
        <p className="chat-mention-hint">Use @username to mention a room member.</p>
        <div className="chat-compose-footer">
          <span className={count > 2_000 ? 'chat-character-count chat-character-count-error' : 'chat-character-count'}>{count.toLocaleString()} / 2,000</span>
          <button className="primary-button" type="submit" disabled={!isValidDraft || sending || syncState === 'unavailable'}>
            {sending ? 'Sending…' : 'Send message'}
          </button>
        </div>
      </form>
    </article>
  );
}
