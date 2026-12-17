'use client';

import type { ChangeEventHandler, FormEventHandler, RefObject } from 'react';
import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { DirectMessageReplyComposer } from './direct-message-reply';
import type { DirectMessageDraftAttachment } from './use-direct-message-compose';
import styles from './direct-message-attachments.module.css';

function formatFileSize(sizeBytes: number): string {
  return sizeBytes < 1_048_576
    ? `${Math.max(1, Math.ceil(sizeBytes / 1_024))} KB`
    : `${(sizeBytes / 1_048_576).toFixed(1)} MB`;
}

export function DirectMessageComposer({
  conversation,
  draft,
  queueing,
  disabled,
  replyTarget,
  selectedAttachments,
  onDraftChange,
  onFilesSelected,
  onRemoveAttachment,
  onDraftBlur,
  onSubmit,
  onCancelReply,
  draftRef,
}: {
  conversation: DirectMessageSummary;
  draft: string;
  queueing: boolean;
  disabled: boolean;
  replyTarget: DirectMessage | null;
  selectedAttachments: readonly DirectMessageDraftAttachment[];
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
  onDraftBlur(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancelReply(): void;
  draftRef: RefObject<HTMLTextAreaElement | null>;
}) {
  return (
    <form className="direct-message-compose" onSubmit={onSubmit}>
      <DirectMessageReplyComposer target={replyTarget} onCancel={onCancelReply} />
      <label htmlFor="directMessageDraft">Message</label>
      <textarea
        ref={draftRef}
        id="directMessageDraft"
        value={draft}
        onChange={onDraftChange}
        onBlur={onDraftBlur}
        maxLength={4_000}
        rows={3}
        placeholder={conversation.peer.isDeleted ? 'This conversation is read-only' : `Message @${conversation.peer.username}`}
        disabled={queueing || disabled}
      />
      <div className={styles.picker}>
        <label htmlFor="directMessageAttachments">Attach files</label>
        <input
          id="directMessageAttachments"
          name="attachments"
          type="file"
          multiple
          onChange={onFilesSelected}
          disabled={queueing || disabled || selectedAttachments.length >= 5}
          aria-describedby="directMessageAttachmentHint"
        />
        <p id="directMessageAttachmentHint" className="field-hint">
          Up to 5 files, 4 MiB each. Files upload when you send the message.
        </p>
        {selectedAttachments.length > 0 ? (
          <ul className={styles.selectedList} aria-label="Selected message attachments">
            {selectedAttachments.map((attachment) => (
              <li className={styles.selectedItem} key={attachment.key}>
                <span className={styles.fileDetails}>
                  <strong>{attachment.file.name}</strong>
                  <span>{formatFileSize(attachment.file.size)} · {attachment.uploaded ? 'Uploaded' : 'Ready to upload'}</span>
                </span>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onRemoveAttachment(attachment.key)}
                  disabled={queueing}
                  aria-label={`Remove ${attachment.file.name}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="direct-message-compose-footer">
        <span className="field-hint">{Array.from(draft).length}/2,000 · {selectedAttachments.length}/5 files</span>
        <button
          className="button-primary"
          type="submit"
          disabled={queueing || disabled || (!draft.trim() && selectedAttachments.length === 0)}
        >
          {queueing ? selectedAttachments.some((attachment) => !attachment.uploaded) ? 'Uploading…' : 'Queueing…' : 'Send'}
        </button>
      </div>
    </form>
  );
}
