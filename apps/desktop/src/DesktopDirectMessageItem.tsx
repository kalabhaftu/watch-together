import type { DirectMessage } from '../../../packages/contracts/direct-messages';
import type { useDesktopDirectMessageMutations } from './useDesktopDirectMessageMutations';
import { formatDirectMessageTime } from './desktop-direct-message-utils';
import { DesktopDirectMessageActions } from './DesktopDirectMessageActions';

type Mutations = ReturnType<typeof useDesktopDirectMessageMutations>;

export function DesktopDirectMessageItem({
  accountId,
  peerId,
  message,
  peerReadSequence,
  readOnly,
  mutations,
}: {
  accountId: string;
  peerId: string;
  message: DirectMessage;
  peerReadSequence: number | null;
  readOnly: boolean;
  mutations: Mutations;
}) {
  const isMine = message.sender.userId.toLowerCase() === accountId.toLowerCase();
  const fromPeer = message.sender.userId.toLowerCase() === peerId.toLowerCase();
  const canMutate = isMine && !readOnly && !mutations.disabled && message.deletedAt === null;
  const isRead = isMine && message.deletedAt === null && peerReadSequence !== null && message.sequence <= peerReadSequence;
  const busy = mutations.mutatingMessageIds.has(message.id);

  return (
    <article className={`desktop-dm-message${fromPeer ? '' : ' is-mine'}`}>
      <div className="desktop-dm-message-meta">
        <strong>{isMine ? 'You' : message.sender.displayName}</strong>
        <time dateTime={message.createdAt}>{formatDirectMessageTime(message.createdAt)}</time>
      </div>
      {message.editedAt && !message.deletedAt ? <span className="desktop-dm-edited">Edited</span> : null}
      <p>{message.deletedAt ? 'Message deleted' : message.content}</p>
      {isMine && message.deletedAt === null ? (
        <span className="desktop-dm-message-status" aria-label={isRead ? 'Read' : 'Sent'}>
          {isRead ? 'Read' : 'Sent'}
        </span>
      ) : null}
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
