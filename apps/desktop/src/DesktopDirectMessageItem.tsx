import type { DirectMessage } from '../../../packages/contracts/direct-messages';
import type { useDesktopDirectMessageMutations } from './useDesktopDirectMessageMutations';
import { formatDirectMessageTime } from './desktop-direct-message-utils';
import { HugeiconsIcon } from '@hugeicons/react';
import { ReplyIcon } from '@hugeicons/core-free-icons';
import { DesktopDirectMessageActions } from './DesktopDirectMessageActions';
import { DesktopDirectMessageReplyPreview } from './DesktopDirectMessageReplyPreview';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { DesktopMessageAttachmentList } from './DesktopMessageAttachmentList';
import { DesktopDirectMessageReactions } from './DesktopDirectMessageReactions';
import type { useDesktopDirectMessageReactions } from './useDesktopDirectMessageReactions';
import { DesktopMessageText } from './DesktopMessageText';
import type { useDesktopDirectMessagePins } from './useDesktopDirectMessagePins';
import { DesktopDirectMessagePinButton } from './DesktopDirectMessagePins';

type Mutations = ReturnType<typeof useDesktopDirectMessageMutations>;

export function DesktopDirectMessageItem({
  accountId,
  peerId,
  message,
  peerReadSequence,
  readOnly,
  mutations,
  reactions,
  pins,
  onReplyTo,
}: {
  accountId: string;
  peerId: string;
  message: DirectMessage;
  peerReadSequence: number | null;
  readOnly: boolean;
  mutations: Mutations;
  reactions: ReturnType<typeof useDesktopDirectMessageReactions>;
  pins: ReturnType<typeof useDesktopDirectMessagePins>;
  onReplyTo(message: DirectMessage): void;
}) {
  const isMine = message.sender.userId.toLowerCase() === accountId.toLowerCase();
  const fromPeer = message.sender.userId.toLowerCase() === peerId.toLowerCase();
  const canMutate = isMine && !readOnly && !mutations.disabled && message.deletedAt === null;
  const canReply = !readOnly && !mutations.disabled && message.deletedAt === null;
  const isRead = isMine && message.deletedAt === null && peerReadSequence !== null && message.sequence <= peerReadSequence;
  const busy = mutations.mutatingMessageIds.has(message.id);

  return (
    <article className={`desktop-dm-message${fromPeer ? '' : ' is-mine'}`}>
      <div className="desktop-dm-message-meta">
        <DesktopProfileAvatar
          viewerId={accountId}
          targetId={message.sender.userId}
          initials={isMine ? 'Y' : Array.from(message.sender.displayName.trim())[0]?.toUpperCase() ?? 'W'}
          className="desktop-dm-message-avatar"
        />
        <strong>{isMine ? 'You' : message.sender.displayName}</strong>
        <time dateTime={message.createdAt}>{formatDirectMessageTime(message.createdAt)}</time>
      </div>
      {message.editedAt && !message.deletedAt ? <span className="desktop-dm-edited">Edited</span> : null}
      {message.replyTo ? <DesktopDirectMessageReplyPreview preview={message.replyTo} /> : null}
      {message.deletedAt || message.content ? <p>{message.deletedAt ? 'Message deleted' : <DesktopMessageText content={message.content} />}</p> : null}
      {message.deletedAt ? null : <DesktopMessageAttachmentList attachments={message.attachments} accountId={accountId} />}
      {!message.deletedAt && !readOnly ? (
        <DesktopDirectMessageReactions
          messageId={message.id}
          reactions={reactions.reactionsByMessage[message.id.toLowerCase()] ?? []}
          pending={reactions.pending}
          disabled={mutations.disabled || !reactions.reactionsByMessage[message.id.toLowerCase()]}
          onToggle={(emoji) => void reactions.toggle(message.id, emoji)}
        />
      ) : null}
      {isMine && message.deletedAt === null ? (
        <span className="desktop-dm-message-status" aria-label={isRead ? 'Read' : 'Sent'}>
          {isRead ? 'Read' : 'Sent'}
        </span>
      ) : null}
      {canReply ? <button className="desktop-dm-icon-button desktop-dm-reply-button" type="button" onClick={() => onReplyTo(message)} aria-label="Reply to message" title="Reply"><HugeiconsIcon icon={ReplyIcon} size={17} aria-hidden /></button> : null}
      {canReply ? <DesktopDirectMessagePinButton messageId={message.id} pins={pins} disabled={busy} /> : null}
      {canMutate ? (
        <DesktopDirectMessageActions
          messageId={message.id}
          content={message.content}
          busy={busy}
          disabled={mutations.disabled}
          onEdit={(content) => mutations.editMessage(message, content)}
          onDelete={() => mutations.deleteMessage(message)}
        />
      ) : null}
    </article>
  );
}
