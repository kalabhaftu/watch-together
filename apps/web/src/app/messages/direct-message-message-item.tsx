'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { MoreHorizontalIcon } from '@hugeicons/core-free-icons';

import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import { formatDirectMessageTime } from './direct-message-format';
import { DirectMessageMessageActions } from './direct-message-message-actions';
import { DirectMessageReplyButton, DirectMessageReplyContext } from './direct-message-reply';
import styles from './direct-message-message-actions.module.css';
import { MessageAttachmentList } from '../message-attachments/message-attachment-list';

type Mutations = ReturnType<typeof useDirectMessageMutations>;

export function DirectMessageMessageItem({
  message,
  peerId,
  peerDisplayName,
  peerReadSequence,
  readOnly,
  replyDisabled,
  mutations,
  onReply,
}: {
  message: DirectMessage;
  peerId: string;
  peerDisplayName: string;
  peerReadSequence: number | null;
  readOnly: boolean;
  replyDisabled: boolean;
  mutations: Mutations;
  onReply(message: DirectMessage): void;
}) {
  const isMine = message.sender.userId !== peerId;
  const isReadByPeer =
    isMine && message.deletedAt === null && peerReadSequence !== null && message.sequence <= peerReadSequence;
  const canEdit = isMine && !readOnly && !mutations.disabled && message.deletedAt === null;
  const busy = mutations.mutatingMessageIds.has(message.id);

  return (
    <div className={`direct-message-bubble${isMine ? ' is-mine' : ''}`}>
      <DirectMessageReplyContext preview={message.replyTo} />
      {message.deletedAt ? (
        <p className={styles.deleted}>Message deleted</p>
      ) : (
        <>
          {message.content ? <p>{message.content}</p> : null}
          <MessageAttachmentList attachments={message.attachments} />
        </>
      )}

      <div className="direct-message-meta">
        <strong className="visually-hidden">{isMine ? 'You' : message.sender.displayName}</strong>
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

        {!readOnly && !message.deletedAt && (
          <details className="dm-actions">
            <summary aria-label="Message actions" title="Message actions">
              <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden />
            </summary>
            <div className="dm-options">
              <DirectMessageReplyButton message={message} disabled={replyDisabled} onReply={onReply} />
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
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
