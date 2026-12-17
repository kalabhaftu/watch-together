'use client';

import type { RoomMessageReplyPreview } from '../../../../../../packages/contracts/room-messages';
import type { ChatMessage } from './room-chat-contracts';
import styles from './room-message-reply.module.css';

export function RoomMessageReplyContext({ preview }: { preview: RoomMessageReplyPreview | null }) {
  if (!preview) return null;
  return (
    <div className={styles.context} role="note" aria-label={`Reply to ${preview.senderDisplayName}`}>
      <span>Reply to {preview.senderDisplayName}</span>
      <p>{preview.excerpt ?? 'Message deleted'}{preview.excerpt === '' && preview.attachmentCount > 0
        ? `📎 ${preview.attachmentCount} ${preview.attachmentCount === 1 ? 'attachment' : 'attachments'}`
        : null}</p>
    </div>
  );
}

export function RoomMessageReplyButton({
  message,
  onReply,
  disabled,
}: {
  message: ChatMessage;
  onReply(message: ChatMessage): void;
  disabled: boolean;
}) {
  if (message.deletedAt) return null;
  return (
    <button
      className={styles.action}
      type="button"
      onClick={() => onReply(message)}
      disabled={disabled}
      aria-label={`Reply to ${message.sender.displayName}`}
    >
      Reply
    </button>
  );
}

export function RoomMessageReplyComposer({
  target,
  onCancel,
}: {
  target: ChatMessage | null;
  onCancel(): void;
}) {
  if (!target) return null;
  return (
    <div className={styles.composer}>
      <div>
        <strong>Replying to {target.sender.displayName}</strong>
        <p>{target.deletedAt ? 'Message deleted' : target.content}</p>
      </div>
      <button className={styles.action} type="button" onClick={onCancel} aria-label="Cancel reply">
        Cancel
      </button>
    </div>
  );
}
