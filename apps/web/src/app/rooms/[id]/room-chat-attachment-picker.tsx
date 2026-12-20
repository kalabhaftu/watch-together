'use client';

import { PaperclipIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import type { ChangeEventHandler } from 'react';
import type { RoomChatAttachmentDraft } from './room-chat-attachment-types';
import styles from './room-chat-attachment-picker.module.css';

export function RoomChatAttachmentPicker({
  items,
  disabled,
  onFilesSelected,
  onRemove,
}: {
  items: readonly RoomChatAttachmentDraft[];
  disabled: boolean;
  onFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemove(key: string): void;
}) {
  return (
    <>
      <div className={styles.picker}>
        <label className={styles.label} title="Attach up to 5 files, 4 MiB each" htmlFor="roomMessageAttachmentInput">
          <HugeiconsIcon icon={PaperclipIcon} size={18} aria-hidden />
          <span className="visually-hidden">Attach files</span>
        </label>
        <input
          id="roomMessageAttachmentInput"
          className={styles.input}
          type="file"
          multiple
          disabled={disabled || items.length >= 5}
          onChange={onFilesSelected}
          aria-describedby="roomMessageAttachmentHelp"
        />
        <p className="visually-hidden" id="roomMessageAttachmentHelp">
          Up to 5 files, 4 MiB each.
        </p>
      </div>
      {items.length > 0 ? (
        <ul className={styles.list} aria-label="Selected attachments">
          {items.map((item) => (
            <li className={styles.item} key={item.key}>
              <span className={styles.file}>
                <strong>{item.file.name}</strong>
                <span>
                  {formatFileSize(item.file.size)} · {item.uploaded ? 'Uploaded' : 'Ready'}
                </span>
              </span>
              <button
                className={styles.remove}
                type="button"
                disabled={disabled}
                onClick={() => onRemove(item.key)}
                aria-label={`Remove ${item.file.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function formatFileSize(sizeBytes: number): string {
  return sizeBytes < 1_024 ? `${sizeBytes} B` : `${(sizeBytes / 1_024).toFixed(sizeBytes < 10_240 ? 1 : 0)} KB`;
}
