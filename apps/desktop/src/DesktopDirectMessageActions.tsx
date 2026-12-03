import { useEffect, useState, type FormEvent } from 'react';
import { isValidDirectMessageContent, MAX_DIRECT_MESSAGE_LENGTH } from '../../../packages/contracts/direct-messages';

export function DesktopDirectMessageActions({
  messageId,
  content,
  busy,
  disabled,
  onEdit,
  onDelete,
}: {
  messageId: string;
  content: string;
  busy: boolean;
  disabled: boolean;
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

  function confirmDelete() {
    if (!window.confirm('Delete this message? Both people will see a deleted-message marker.')) return;
    void onDelete();
  }

  if (editing) {
    return (
      <form className="desktop-dm-mutation-form" onSubmit={submit}>
        <label className="sr-only" htmlFor={`desktop-dm-edit-${messageId}`}>Edit message</label>
        <textarea
          id={`desktop-dm-edit-${messageId}`}
          value={draft}
          maxLength={MAX_DIRECT_MESSAGE_LENGTH * 2}
          rows={3}
          autoFocus
          disabled={disabled || busy}
          onChange={(event) => setDraft(event.currentTarget.value)}
        />
        <div className="desktop-dm-mutation-actions">
          <button className="text-button" type="button" onClick={() => { setDraft(content); setEditing(false); }} disabled={disabled || busy}>Cancel</button>
          <button className="text-button" type="submit" disabled={disabled || busy || !isValidDirectMessageContent(draft)}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="desktop-dm-message-actions">
      <button className="text-button" type="button" onClick={() => setEditing(true)} disabled={disabled || busy} aria-label="Edit message">Edit</button>
      <button className="text-button" type="button" onClick={confirmDelete} disabled={disabled || busy} aria-label="Delete message">
        {busy ? 'Deleting…' : 'Delete'}
      </button>
    </div>
  );
}
