import type { ReactNode, Ref } from 'react';
import type { RoomMessage, SyncState } from './useDesktopRoomChat';

export function formatDesktopRoomChatTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(parsed);
}

export function DesktopRoomChatHistory({
  messages,
  syncState,
  listRef,
  renderReactions,
}: {
  messages: readonly RoomMessage[];
  syncState: SyncState;
  listRef: Ref<HTMLDivElement>;
  renderReactions(messageId: string): ReactNode;
}) {
  return (
    <div
      className="chat-message-list"
      ref={listRef}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Room messages"
    >
      {messages.length ? messages.map((message) => (
        <div className="chat-message" data-reaction-message-id={message.id} key={message.sequence}>
          <span className="chat-avatar" aria-hidden="true">{message.sender.displayName.slice(0, 1).toUpperCase()}</span>
          <div className="chat-message-content">
            <div className="chat-message-meta">
              <strong>{message.sender.displayName}</strong>
              <span>@{message.sender.username}</span>
              <time dateTime={message.createdAt}>{formatDesktopRoomChatTime(message.createdAt)}</time>
            </div>
            <p>{message.content}</p>
            {renderReactions(message.id)}
          </div>
        </div>
      )) : (
        <p className="chat-empty" role="status">
          {syncState === 'loading' ? 'Loading recent messages…' : 'No messages yet. Say hello to your room.'}
        </p>
      )}
    </div>
  );
}
