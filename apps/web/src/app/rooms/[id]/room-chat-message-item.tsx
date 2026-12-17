'use client';

import type { ChatMessage } from './room-chat-contracts';
import type { RoomMessageReaction, RoomReactionEmoji } from '../../../../../../packages/contracts/room-reactions';
import { ProfileAvatar } from '../../profile-photos/profile-avatar';
import { RoomMessageActions } from './room-message-actions';
import type { useRoomMessageActions } from './use-room-message-actions';
import { RoomMessagePinButton } from './room-message-pins';
import type { useRoomMessagePins } from './use-room-message-pins';
import { RoomMessageReactions } from './room-message-reactions';
import { RoomMessageReplyButton, RoomMessageReplyContext } from './room-message-reply';
import { MessageAttachmentList } from '../../message-attachments/message-attachment-list';

type MessageActions = ReturnType<typeof useRoomMessageActions>;
type MessagePins = ReturnType<typeof useRoomMessagePins>;

function messageTime(value: string) {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export function RoomChatMessageItem({
  message,
  isOwner,
  signedOut,
  accessRevoked,
  actions,
  pins,
  reactions,
  pendingReactions,
  reactionsDisabled,
  onToggleReaction,
  onReply,
}: {
  message: ChatMessage;
  isOwner: boolean;
  signedOut: boolean;
  accessRevoked: boolean;
  actions: MessageActions;
  pins: MessagePins;
  reactions: readonly RoomMessageReaction[];
  pendingReactions: Readonly<Record<string, boolean>>;
  reactionsDisabled: boolean;
  onToggleReaction(messageId: string, emoji: RoomReactionEmoji): void | Promise<void>;
  onReply(message: ChatMessage): void;
}) {
  const initials = Array.from(message.sender.displayName.trim())[0]?.toUpperCase() ?? 'W';
  return (
    <>
      <ProfileAvatar userId={message.sender.userId} initials={initials} className="chat-avatar" />
      <div className="chat-message-body">
        <RoomMessageReplyContext preview={message.replyTo} />
        <div className="chat-message-heading">
          <strong>{message.sender.displayName}</strong>
          <span>@{message.sender.username}</span>
          <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
        </div>
        {message.deletedAt ? (
          <p className="chat-message-deleted">Message deleted</p>
        ) : actions.editingMessageId === message.id ? null : (
          <>
            {message.content ? <p>{message.content}</p> : null}
            <MessageAttachmentList attachments={message.attachments} />
          </>
        )}
        {message.editedAt && !message.deletedAt ? <span className="chat-message-edited">Edited</span> : null}
        {!message.deletedAt ? (
          <RoomMessageReplyButton message={message} onReply={onReply} disabled={signedOut || accessRevoked} />
        ) : null}
        <RoomMessagePinButton message={message} isOwner={isOwner} state={pins} />
        {!message.deletedAt ? <RoomMessageActions message={message} actions={actions} /> : null}
        {!message.deletedAt ? (
          <RoomMessageReactions
            messageId={message.id}
            reactions={reactions}
            pendingReactions={pendingReactions}
            disabled={reactionsDisabled}
            onToggle={(emoji) => onToggleReaction(message.id, emoji)}
          />
        ) : null}
      </div>
    </>
  );
}
