import type { ReactNode, Ref } from 'react';
import type { useDesktopRoomMessageMutations } from './useDesktopRoomMessageMutations';
import { DesktopRoomMessage } from './DesktopRoomMessage';
import type { RoomMessage, SyncState } from './useDesktopRoomChat';

export function DesktopRoomChatHistory({
  messages,
  accountId,
  mutations,
  onReply,
  syncState,
  listRef,
  renderReactions,
}: {
  messages: readonly RoomMessage[];
  accountId: string;
  mutations: ReturnType<typeof useDesktopRoomMessageMutations>;
  onReply(message: RoomMessage): void;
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
      aria-relevant="additions text"
      aria-label="Room messages"
    >
      {messages.length ? messages.map((message) => (
        <DesktopRoomMessage
          key={message.sequence}
          message={message}
          accountId={accountId}
          actions={mutations}
          onReply={onReply}
          renderReactions={renderReactions}
        />
      )) : (
        <p className="chat-empty" role="status">
          {syncState === 'loading' ? 'Loading recent messages…' : 'No messages yet. Say hello to your room.'}
        </p>
      )}
    </div>
  );
}
