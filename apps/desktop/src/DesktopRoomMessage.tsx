import type { ReactNode } from 'react';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import type { useDesktopRoomMessageMutations } from './useDesktopRoomMessageMutations';
import { DesktopRoomMessageActions } from './DesktopRoomMessageActions';
import { formatDesktopRoomChatTime } from './desktop-room-message-utils';

type MessageActions = ReturnType<typeof useDesktopRoomMessageMutations>;

export function DesktopRoomMessage({
  message,
  accountId,
  actions,
  renderReactions,
}: {
  message: RoomMessage;
  accountId: string;
  actions: MessageActions;
  renderReactions(messageId: string): ReactNode;
}) {
  return (
    <div className="chat-message" data-reaction-message-id={message.deletedAt ? undefined : message.id}>
      <span className="chat-avatar" aria-hidden="true">{message.sender.displayName.slice(0, 1).toUpperCase()}</span>
      <div className="chat-message-content">
        <div className="chat-message-meta">
          <strong>{message.sender.displayName}</strong>
          <span>@{message.sender.username}</span>
          <time dateTime={message.createdAt}>{formatDesktopRoomChatTime(message.createdAt)}</time>
        </div>
        {message.editedAt && !message.deletedAt ? <span className="desktop-room-message-edited">Edited</span> : null}
        <p className={message.deletedAt ? 'desktop-room-message-deleted' : undefined}>
          {message.deletedAt ? 'Message deleted' : message.content}
        </p>
        {message.deletedAt ? null : renderReactions(message.id)}
        {message.sender.userId.toLowerCase() === accountId.toLowerCase()
          ? <DesktopRoomMessageActions message={message} actions={actions} />
          : null}
      </div>
    </div>
  );
}
