'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { PaperclipIcon, SentIcon, Cancel01Icon, Loading03Icon } from '@hugeicons/core-free-icons';

import { useRef, type ChangeEventHandler, type FormEventHandler, type RefObject } from 'react';

import {
  MAX_DIRECT_MESSAGE_LENGTH,
  type DirectMessage,
  type DirectMessageSummary,
} from '../../../../../packages/contracts/direct-messages';
import { DirectMessageReplyComposer } from './direct-message-reply';
import type { DirectMessageDraftAttachment } from './use-direct-message-compose';
import styles from './direct-message-attachments.module.css';
import { MessageEmojiPicker } from '../ui/message-emoji-picker';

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
  onDraftChange(value: string): void;
  onFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
  onDraftBlur(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancelReply(): void;
  draftRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const canAttach = !queueing && !disabled && selectedAttachments.length < 5;
  const canSend = !queueing && !disabled && (draft.trim().length > 0 || selectedAttachments.length > 0);
  const length = Array.from(draft).length;
  return (
    <form className="direct-message-compose" onSubmit={onSubmit}>
      <DirectMessageReplyComposer target={replyTarget} onCancel={onCancelReply} />
      {selectedAttachments.length > 0 ? (
        <ul className={styles.selectedList} aria-label="Selected message attachments">
          {selectedAttachments.map((attachment) => (
            <li className={styles.selectedItem} key={attachment.key}>
              <span className={styles.fileDetails}>
                <strong>{attachment.file.name}</strong>
                <span>
                  {formatFileSize(attachment.file.size)} · {attachment.uploaded ? 'Uploaded' : 'Ready to upload'}
                </span>
              </span>
              <button
                className="dm-icon"
                type="button"
                onClick={() => onRemoveAttachment(attachment.key)}
                disabled={queueing}
                aria-label={`Remove ${attachment.file.name}`}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="dm-input-bar">
        <input ref={fileInput} type="file" hidden multiple onChange={onFilesSelected} disabled={!canAttach} />
        <button
          className="dm-icon"
          type="button"
          title="Attach files · Up to 5 files, 4 MiB each"
          aria-label="Attach files"
          aria-describedby="dm-file-limit"
          disabled={!canAttach}
          onClick={() => fileInput.current?.click()}
        >
          <HugeiconsIcon icon={PaperclipIcon} size={20} aria-hidden />
        </button>
        <span id="dm-file-limit" className="visually-hidden">
          Up to 5 files, 4 MiB each. Files upload when sent.
        </span>
        <textarea
          ref={draftRef}
          id="directMessageDraft"
          rows={1}
          aria-label="Message"
          value={draft}
          onChange={(event) => onDraftChange(event.currentTarget.value)}
          onBlur={onDraftBlur}
          maxLength={MAX_DIRECT_MESSAGE_LENGTH}
          placeholder={'Message @' + conversation.peer.username}
          disabled={queueing || disabled}
          onKeyDown={(event) => {
            if (
              event.key !== 'Enter' ||
              event.shiftKey ||
              event.nativeEvent.isComposing ||
              event.keyCode === 229 ||
              !window.matchMedia('(pointer: fine)').matches
            )
              return;
            event.preventDefault();
            if (canSend && !event.repeat) event.currentTarget.form?.requestSubmit();
          }}
        />
        <MessageEmojiPicker draft={draft} draftRef={draftRef} maxCodePoints={MAX_DIRECT_MESSAGE_LENGTH}
          disabled={queueing || disabled} onChange={onDraftChange} />
        <button
          className="dm-icon dm-send"
          type="submit"
          title="Send message"
          aria-label={queueing ? 'Sending message' : 'Send message'}
          disabled={!canSend}
        >
          <HugeiconsIcon icon={queueing ? Loading03Icon : SentIcon} size={20} aria-hidden />
        </button>
      </div>
      {length >= MAX_DIRECT_MESSAGE_LENGTH - 200 && (
        <span className="field-hint">
          {length}/{MAX_DIRECT_MESSAGE_LENGTH}
        </span>
      )}
    </form>
  );
}
