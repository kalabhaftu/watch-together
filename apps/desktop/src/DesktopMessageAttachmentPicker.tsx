import type { ChangeEventHandler } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { PaperclipIcon } from '@hugeicons/core-free-icons';
import { MAX_MESSAGE_ATTACHMENTS } from '../../../packages/contracts/message-attachments';
import type { DesktopMessageAttachmentDraft } from './useDesktopMessageAttachments';
import './styles/desktop-message-attachments.css';

function formatFileSize(sizeBytes: number): string {
  return sizeBytes < 1_048_576
    ? `${Math.max(1, Math.ceil(sizeBytes / 1_024))} KB`
    : `${(sizeBytes / 1_048_576).toFixed(1)} MB`;
}

export function DesktopMessageAttachmentPicker({
  inputId,
  items,
  disabled,
  uploading,
  status,
  onFilesSelected,
  onRemove,
  compact = false,
}: {
  inputId: string;
  items: readonly DesktopMessageAttachmentDraft[];
  disabled: boolean;
  uploading: boolean;
  status: string;
  onFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemove(key: string): void;
  compact?: boolean;
}) {
  return (
    <div className={`desktop-message-attachment-picker${compact ? ' is-compact' : ''}`}>
      <label htmlFor={inputId} title="Attach files">{compact ? <><HugeiconsIcon icon={PaperclipIcon} size={20} aria-hidden /><span className="sr-only">Attach files</span></> : 'Attach files'}</label>
      <input
        id={inputId}
        name="message-attachments"
        type="file"
        multiple
        onChange={onFilesSelected}
        disabled={disabled || uploading || items.length >= MAX_MESSAGE_ATTACHMENTS}
        aria-describedby={`${inputId}-hint ${inputId}-status`}
      />
      <p id={`${inputId}-hint`} className="desktop-message-attachment-hint">
        Choose up to {MAX_MESSAGE_ATTACHMENTS} files, 4 MiB each. They upload when you send the message.
      </p>
      <p id={`${inputId}-status`} className="desktop-message-attachment-status" role="status" aria-live="polite">
        {status}
      </p>
      {items.length > 0 ? (
        <ul className="desktop-message-attachment-drafts" aria-label="Selected attachments">
          {items.map((item) => (
            <li key={item.key}>
              <span>
                <strong>{item.file.name}</strong>
                <small>{formatFileSize(item.file.size)} · {item.uploaded ? 'Uploaded' : 'Ready'}</small>
              </span>
              <button type="button" className="text-button" onClick={() => onRemove(item.key)} disabled={disabled || uploading}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
