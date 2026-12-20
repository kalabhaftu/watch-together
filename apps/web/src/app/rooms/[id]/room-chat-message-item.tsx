'use client';

import { useState } from 'react';
import { MoreHorizontalIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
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
  const [expanded, setExpanded] = useState(false);
  const managing = actions.editingMessageId === message.id || actions.confirmingDeleteId === message.id;
  const initials = Array.from(message.sender.displayName.trim())[0]?.toUpperCase() ?? 'W';
  return (
    <>
      <ProfileAvatar userId={message.sender.userId} initials={initials} className="chat-avatar" />
      <div className="chat-message-body" data-expanded={expanded}>
        <RoomMessageReplyContext preview={message.replyTo} />
        <div className="chat-message-heading">
          <strong>{message.sender.displayName}</strong>
          <span>@{message.sender.username}</span>
          <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
          {!message.deletedAt && !managing && (
            <button
              type="button"
              className="chat-more"
              aria-label="Message actions and reactions"
              title="Message actions and reactions"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden />
            </button>
          )}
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
        {!message.deletedAt && (expanded || managing) && (
          <div className="chat-message-options">
            <RoomMessageReplyButton
              message={message}
              onReply={(target) => {
                setExpanded(false);
                onReply(target);
              }}
              disabled={signedOut || accessRevoked}
            />
            <RoomMessagePinButton message={message} isOwner={isOwner} state={pins} />
            <RoomMessageActions message={message} actions={actions} />
          </div>
        )}
        {!message.deletedAt && (expanded || reactions.length > 0) ? (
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
