'use client';

import { useState, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../../../packages/contracts/direct-messages';
import styles from './direct-message-message-actions.module.css';

export function DirectMessageEditor({
  messageId,
  content,
  busy,
  onEdit,
  onClose,
}: {
  messageId: string;
  content: string;
  busy: boolean;
  onEdit(content: string): Promise<boolean>;
  onClose(): void;
}) {
  const [draft, setDraft] = useState(content);



  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onEdit(draft).then((saved) => {
      if (saved) onClose();
    });
  }

  return (
<form className={styles.editForm} onSubmit={submit}>
          <label className="visually-hidden" htmlFor={`direct-message-edit-${messageId}`}>
            Edit message
          </label>
          <textarea
            id={`direct-message-edit-${messageId}`}
            className={styles.editInput}
            value={draft}
            maxLength={MAX_DIRECT_MESSAGE_LENGTH}
            onChange={(event) => setDraft(event.currentTarget.value)}
            disabled={busy}
            onKeyDown={event=>{if(event.key==="Escape"&&!busy){event.preventDefault();onClose()}}}
 autoFocus
          />
          <div className={styles.editActions}>
            <button className="text-action" type="button" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="text-action" type="submit" disabled={busy || !draft.trim()}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
);
}
