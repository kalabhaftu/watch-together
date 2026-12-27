import type { ReactNode, Ref } from 'react';
import type { useDesktopRoomMessageMutations } from './useDesktopRoomMessageMutations';
import { DesktopRoomMessage } from './DesktopRoomMessage';
import type { RoomMessage, SyncState } from './useDesktopRoomChat';

export function DesktopRoomChatHistory({
  messages,
  readCounts,
  roomId,
  accountId,
  mutations,
  onReply,
  canReply,
  renderPinAction,
  syncState,
  listRef,
  renderReactions,
}: {
  messages: readonly RoomMessage[];
  readCounts: ReadonlyMap<string, number>;
  roomId: string;
  accountId: string;
  mutations: ReturnType<typeof useDesktopRoomMessageMutations>;
  onReply(message: RoomMessage): void;
  canReply: boolean;
  renderPinAction(message: RoomMessage): ReactNode;
  syncState: SyncState;
  listRef: Ref<HTMLDivElement>;
  renderReactions(messageId: string, picker?: boolean): ReactNode;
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
          readCount={readCounts.get(message.id.toLowerCase())}
          roomId={roomId}
          accountId={accountId}
          actions={mutations}
          onReply={onReply}
          canReply={canReply}
          renderPinAction={renderPinAction}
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
