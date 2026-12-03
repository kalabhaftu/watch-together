'use client';

import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import { formatDirectMessageTime } from './direct-message-format';
import { DirectMessageMessageActions } from './direct-message-message-actions';
import styles from './direct-message-message-actions.module.css';

type Mutations = ReturnType<typeof useDirectMessageMutations>;

export function DirectMessageMessageItem({
  message,
  peerId,
  peerDisplayName,
  peerReadSequence,
  readOnly,
  mutations,
}: {
  message: DirectMessage;
  peerId: string;
  peerDisplayName: string;
  peerReadSequence: number | null;
  readOnly: boolean;
  mutations: Mutations;
}) {
  const isMine = message.sender.userId !== peerId;
  const isReadByPeer = isMine && message.deletedAt === null &&
    peerReadSequence !== null && message.sequence <= peerReadSequence;
  const canEdit = isMine && !readOnly && !mutations.disabled && message.deletedAt === null;
  const busy = mutations.mutatingMessageIds.has(message.id);

  return (
    <li className={`direct-message-bubble${isMine ? ' is-mine' : ''}`}>
      <div className="direct-message-meta">
        <strong>{isMine ? 'You' : message.sender.displayName}</strong>
        <time dateTime={message.createdAt}>{formatDirectMessageTime(message.createdAt)}</time>
        {message.editedAt ? <span className={styles.edited}>Edited</span> : null}
        {isMine && message.deletedAt === null ? (
          <span
            className="direct-message-message-status"
            aria-label={isReadByPeer ? `Read by ${peerDisplayName}` : 'Sent'}
          >
            {isReadByPeer ? 'Read' : 'Sent'}
          </span>
        ) : null}
      </div>
      {message.deletedAt ? <p className={styles.deleted}>Message deleted</p> : <p>{message.content}</p>}
      {canEdit ? (
        <DirectMessageMessageActions
          messageId={message.id}
          content={message.content}
          disabled={mutations.disabled}
          busy={busy}
          onEdit={(content) => mutations.editMessage(message, content)}
          onDelete={() => mutations.deleteMessage(message)}
        />
      ) : null}
    </li>
  );
}
