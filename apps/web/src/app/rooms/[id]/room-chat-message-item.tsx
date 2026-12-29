'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { MoreHorizontalIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ChatMessage } from './room-chat-contracts';
import type { RoomMessageReaction, RoomReactionEmoji } from '../../../../../../packages/contracts/room-reactions';
import { ProfileAvatar } from '../../profile-photos/profile-avatar';
import { RoomMessageActions } from './room-message-actions';
import type { useRoomMessageActions } from './use-room-message-actions';
import type { useRoomMessagePins } from './use-room-message-pins';
import { RoomMessageReactions } from './room-message-reactions';
import { RoomMessageReplyContext } from './room-message-reply';
import { RoomMessageContextMenu, type MessageMenuAnchor } from './room-message-context-menu';
import { RoomMessageReportDialog } from './room-message-report-dialog';
import { MessageAttachmentList } from '../../message-attachments/message-attachment-list';
import { MessageText } from '../../ui/message-text';
import { MessageImagePreviews } from '../../ui/message-image-previews';
import { RoomMessageReadCount } from './room-message-read-count';

type MessageActions = ReturnType<typeof useRoomMessageActions>;
type MessagePins = ReturnType<typeof useRoomMessagePins>;

function messageTime(value: string) {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function playbackTimeLabel(positionMs: number): string {
  const seconds = Math.floor(positionMs / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}

export function RoomChatMessageItem({
  message,
  readCount,
  playbackTimeMs,
  currentAccountId,
  isOwner,
  canReply,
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
  readCount: number | undefined;
  playbackTimeMs: number | null;
  currentAccountId: string | null;
  isOwner: boolean;
  canReply: boolean;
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
  const [menuAnchor, setMenuAnchor] = useState<MessageMenuAnchor | null>(null);
  const [reporting, setReporting] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const managing = actions.editingMessageId === message.id || actions.confirmingDeleteId === message.id;
  const isMine = message.sender.userId.toLowerCase() === currentAccountId?.toLowerCase();
  const canReport = !!currentAccountId && !isMine && !signedOut && !accessRevoked && !message.deletedAt;

  const closeMenu = useCallback(() => {
    const restore = menuAnchor?.restoreFocus;
    setMenuAnchor(null);
    restore?.focus({ preventScroll: true });
  }, [menuAnchor]);

  useEffect(() => {
    if (message.deletedAt || managing) {
      setMenuAnchor((current) => (current ? null : current));
    }
  }, [managing, message.deletedAt]);

  const toggleMenuFromButton = useCallback(() => {
    if (menuAnchor) {
      closeMenu();
      return;
    }
    const trigger = moreRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    setMenuAnchor({
      x: rect.right,
      y: rect.bottom + 4,
      restoreFocus: trigger,
      trigger: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
    });
  }, [closeMenu, menuAnchor]);

  const handleContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (message.deletedAt || window.getSelection()?.toString()) return;
      const target = event.target;
      if (target instanceof Element && target.closest('a, button, input, textarea, select, video, iframe')) return;
      event.preventDefault();
      setMenuAnchor({ x: event.clientX, y: event.clientY, restoreFocus: moreRef.current });
    },
    [message.deletedAt],
  );

  const initials = Array.from(message.sender.displayName.trim())[0]?.toUpperCase() ?? 'W';
  return (
    <>
      {!isMine ? <ProfileAvatar userId={message.sender.userId} initials={initials} className="chat-avatar" /> : null}
      <div className="chat-message-body" data-own-message={isMine ? 'true' : undefined} onContextMenu={handleContextMenu}>
        <RoomMessageReplyContext preview={message.replyTo} />
        <div className="chat-message-heading">
          <strong>{isMine ? 'You' : message.sender.displayName}</strong>
          {!isMine ? <span>@{message.sender.username}</span> : null}
          <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
          {isMine && !message.deletedAt && (readCount === undefined
            ? <span>Sent</span> : <RoomMessageReadCount count={readCount} />)}
          {!message.deletedAt && playbackTimeMs !== null ? (
            <span title="Room playback time when the server accepted this message">Playback {playbackTimeLabel(playbackTimeMs)}</span>
          ) : null}
          {!message.deletedAt && (
            <button
              ref={moreRef}
              type="button"
              className="chat-more"
              aria-label="Message actions and reactions"
              title="Message actions and reactions"
              aria-haspopup="menu"
              aria-expanded={menuAnchor !== null}
              onClick={toggleMenuFromButton}
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden />
            </button>
          )}
        </div>
        {message.deletedAt ? (
          <p className="chat-message-deleted">Message deleted</p>
        ) : actions.editingMessageId === message.id ? null : (
          <>
            {message.content ? <p><MessageText content={message.content} /></p> : null}
            {message.content ? <MessageImagePreviews content={message.content} /> : null}
            <MessageAttachmentList attachments={message.attachments} />
          </>
        )}
        {message.editedAt && !message.deletedAt ? <span className="chat-message-edited">Edited</span> : null}
        {!message.deletedAt && managing && (
          <div className="chat-message-options">
            <RoomMessageActions message={message} actions={actions} />
          </div>
        )}
        {!message.deletedAt && reactions.length > 0 ? (
          <RoomMessageReactions
            messageId={message.id}
            reactions={reactions}
            pendingReactions={pendingReactions}
            disabled={reactionsDisabled}
            onToggle={(emoji) => onToggleReaction(message.id, emoji)}
          />
        ) : null}
        {!message.deletedAt && menuAnchor ? (
          <RoomMessageContextMenu
            message={message}
            anchor={menuAnchor}
            isOwner={isOwner}
            canReply={canReply}
            signedOut={signedOut}
            accessRevoked={accessRevoked}
            actions={actions}
            pins={pins}
            reactions={reactions}
            pendingReactions={pendingReactions}
            reactionsDisabled={reactionsDisabled}
            onToggleReaction={onToggleReaction}
            onReply={onReply}
            onReport={canReport ? () => setReporting(true) : undefined}
            onClose={closeMenu}
          />
        ) : null}
        {reporting && canReport ? <RoomMessageReportDialog roomId={message.roomId} messageId={message.id}
          onClose={() => setReporting(false)} /> : null}
      </div>
    </>
  );
}
