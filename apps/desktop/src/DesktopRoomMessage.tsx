import type { ReactNode } from 'react';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import type { useDesktopRoomMessageMutations } from './useDesktopRoomMessageMutations';
import { DesktopRoomMessageActions } from './DesktopRoomMessageActions';
import {
  DesktopRoomMessageReplyButton,
  DesktopRoomMessageReplyContext,
} from './DesktopRoomMessageReply';
import { formatDesktopRoomChatTime } from './desktop-room-message-utils';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { DesktopMessageAttachmentList } from './DesktopMessageAttachmentList';

type MessageActions = ReturnType<typeof useDesktopRoomMessageMutations>;

export function DesktopRoomMessage({
  message,
  accountId,
  actions,
  onReply,
  renderPinAction,
  renderReactions,
}: {
  message: RoomMessage;
  accountId: string;
  actions: MessageActions;
  onReply(message: RoomMessage): void;
  renderPinAction(message: RoomMessage): ReactNode;
  renderReactions(messageId: string): ReactNode;
}) {
  return (
    <div className="chat-message" data-reaction-message-id={message.deletedAt ? undefined : message.id}>
      <DesktopProfileAvatar viewerId={accountId} targetId={message.sender.userId} initials={message.sender.displayName.slice(0, 1).toUpperCase()} className="chat-avatar" />
      <div className="chat-message-content">
        <div className="chat-message-meta">
          <strong>{message.sender.displayName}</strong>
          <span>@{message.sender.username}</span>
          <time dateTime={message.createdAt}>{formatDesktopRoomChatTime(message.createdAt)}</time>
        </div>
        {message.deletedAt ? null : <DesktopRoomMessageReplyContext preview={message.replyTo} />}
        {message.editedAt && !message.deletedAt ? <span className="desktop-room-message-edited">Edited</span> : null}
        {message.deletedAt || message.content ? (
          <p className={message.deletedAt ? 'desktop-room-message-deleted' : undefined}>
            {message.deletedAt ? 'Message deleted' : message.content}
          </p>
        ) : null}
        {message.deletedAt ? null : <DesktopMessageAttachmentList attachments={message.attachments} accountId={accountId} />}
        <DesktopRoomMessageReplyButton message={message} onReply={onReply} />
        {renderPinAction(message)}
        {message.deletedAt ? null : renderReactions(message.id)}
        {message.sender.userId.toLowerCase() === accountId.toLowerCase()
          ? <DesktopRoomMessageActions message={message} actions={actions} />
          : null}
      </div>
    </div>
  );
}
