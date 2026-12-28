'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { ReplyIcon } from '@hugeicons/core-free-icons';
import type { DirectMessage, DirectMessageReplyPreview } from '../../../../../packages/contracts/direct-messages';
import styles from './direct-message-reply.module.css';

const attachmentCountPluralRules = new Intl.PluralRules();

function attachmentSummary(count: number): string {
  return `📎 ${count} ${attachmentCountPluralRules.select(count) === 'one' ? 'attachment' : 'attachments'}`;
}

export function DirectMessageReplyContext({ preview }: { preview: DirectMessageReplyPreview | null }) {
  if (!preview) return null;
  return (
    <div className={styles.context} role="note" aria-label={`Reply to ${preview.senderDisplayName}`}>
      <span>Reply to {preview.senderDisplayName}</span>
      <p>{preview.excerpt ?? 'Message deleted'}{preview.excerpt === '' && preview.attachmentCount > 0
        ? attachmentSummary(preview.attachmentCount)
        : null}</p>
    </div>
  );
}

export function DirectMessageReplyButton({
  message,
  disabled,
  onReply,
}: {
  message: DirectMessage;
  disabled: boolean;
  onReply(message: DirectMessage): void;
}) {
  if (message.deletedAt !== null) return null;
  return (
    <button
      role="menuitem" tabIndex={-1}
      type="button"
      onClick={() => onReply(message)}
      disabled={disabled}
      aria-label={`Reply to ${message.sender.displayName}`}
    >
      <HugeiconsIcon icon={ReplyIcon} size={17} aria-hidden /> Reply
    </button>
  );
}

export function DirectMessageReplyComposer({
  target,
  onCancel,
}: {
  target: DirectMessage | null;
  onCancel(): void;
}) {
  if (!target) return null;
  return (
    <div className={styles.composer}>
      <div>
        <strong>Replying to {target.sender.displayName}</strong>
        <p>{target.deletedAt !== null ? 'Message deleted' : target.content}</p>
      </div>
      <button className={styles.action} type="button" onClick={onCancel} aria-label="Cancel reply">
        Cancel
      </button>
    </div>
  );
}
