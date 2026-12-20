'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../../../packages/contracts/direct-messages';
import styles from './direct-message-message-actions.module.css';

export function DirectMessageMessageActions({
  messageId,
  content,
  disabled,
  busy,
  onEdit,
  onDelete,
}: {
  messageId: string;
  content: string;
  disabled: boolean;
  busy: boolean;
  onEdit(content: string): Promise<boolean>;
  onDelete(): Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);

  useEffect(() => {
    if (!editing) setDraft(content);
  }, [content, editing]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onEdit(draft).then((saved) => {
      if (saved) setEditing(false);
    });
  }

  function cancelEdit() {
    setDraft(content);
    setEditing(false);
  }

  function confirmDelete() {
    if (!window.confirm('Delete this message for both people? Both will see that it was deleted.')) return;
    void onDelete();
  }

  return (
    <div className={styles.actions}>
      {editing ? (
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
            disabled={disabled || busy}
            autoFocus
          />
          <div className={styles.editActions}>
            <button className="text-action" type="button" onClick={cancelEdit} disabled={disabled || busy}>
              Cancel
            </button>
            <button className="text-action" type="submit" disabled={disabled || busy || !draft.trim()}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <button
            className="text-action"
            type="button"
            onClick={() => setEditing(true)}
            disabled={disabled || busy}
            aria-label="Edit message"
          >
            Edit
          </button>
          <button
            className="text-action"
            type="button"
            onClick={confirmDelete}
            disabled={disabled || busy}
            aria-label="Delete message"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </>
      )}
    </div>
  );
}
