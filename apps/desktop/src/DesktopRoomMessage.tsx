import { useState, type ReactNode } from 'react';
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
import { DesktopRoomMessageMenu, useDesktopRoomMessageMenu } from './DesktopRoomMessageMenu';
import { DesktopRoomMessageReportForm } from './DesktopRoomMessageReportForm';
import { DesktopMessageText } from './DesktopMessageText';

type MessageActions = ReturnType<typeof useDesktopRoomMessageMutations>;

export function DesktopRoomMessage({
  message,
  readCount,
  roomId,
  accountId,
  actions,
  onReply,
  canReply,
  renderPinAction,
  renderReactions,
}: {
  message: RoomMessage;
  readCount: number | undefined;
  roomId: string;
  accountId: string;
  actions: MessageActions;
  onReply(message: RoomMessage): void;
  canReply: boolean;
  renderPinAction(message: RoomMessage): ReactNode;
  renderReactions(messageId: string, picker?: boolean): ReactNode;
}) {
  const menu = useDesktopRoomMessageMenu();
  const [reporting, setReporting] = useState(false);
  const editing = actions.editingMessageId === message.id || actions.confirmingDeleteId === message.id;
  return (
    <div className="chat-message" data-reaction-message-id={message.deletedAt ? undefined : message.id}
      onContextMenu={message.deletedAt || editing ? undefined : menu.openAt}>
      <DesktopProfileAvatar viewerId={accountId} targetId={message.sender.userId} initials={message.sender.displayName.slice(0, 1).toUpperCase()} className="chat-avatar" />
      <div className="chat-message-content">
        <div className="chat-message-meta">
          <strong>{message.sender.displayName}</strong>
          <span>@{message.sender.username}</span>
          <time dateTime={message.createdAt}>{formatDesktopRoomChatTime(message.createdAt)}</time>
          {message.sender.userId.toLowerCase() === accountId.toLowerCase() && !message.deletedAt && (
            <span title={readCount ? `${readCount} other members read through this message` : 'No confirmed readers'}>
              {readCount ? `Read by ${readCount}` : 'Sent'}
            </span>
          )}
        </div>
        {message.deletedAt ? null : <DesktopRoomMessageReplyContext preview={message.replyTo} />}
        {message.editedAt && !message.deletedAt ? <span className="desktop-room-message-edited">Edited</span> : null}
        {message.deletedAt || message.content ? (
          <p className={message.deletedAt ? 'desktop-room-message-deleted' : undefined}>
            {message.deletedAt ? 'Message deleted' : <DesktopMessageText content={message.content} />}
          </p>
        ) : null}
        {message.deletedAt ? null : <DesktopMessageAttachmentList attachments={message.attachments} accountId={accountId} />}
        {message.deletedAt ? null : renderReactions(message.id)}
        {editing || actions.error?.messageId === message.id ? <DesktopRoomMessageActions message={message} actions={actions} /> : null}
        {reporting && !message.deletedAt && <DesktopRoomMessageReportForm roomId={roomId} messageId={message.id} onClose={() => setReporting(false)} />}
      </div>
      {!message.deletedAt && !editing && (
        <DesktopRoomMessageMenu menu={menu}>
          {canReply && <DesktopRoomMessageReplyButton message={message} onReply={onReply} />}
          {renderPinAction(message)}
          {message.sender.userId !== accountId && <button className="text-button" type="button" onClick={() => setReporting(true)}>Report message</button>}
          {<DesktopRoomMessageActions message={message} actions={actions} />}
          {renderReactions(message.id, true)}
        </DesktopRoomMessageMenu>
      )}
    </div>
  );
}
