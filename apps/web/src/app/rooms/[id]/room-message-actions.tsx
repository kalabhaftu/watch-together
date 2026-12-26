'use client';

import styles from './room-message-actions.module.css';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { ChatMessage } from './room-chat-contracts';
import type { useRoomMessageActions } from './use-room-message-actions';

type RoomMessageActionsState = ReturnType<typeof useRoomMessageActions>;

export function RoomMessageActions({
  message,
  actions,
}: {
  message: ChatMessage;
  actions: RoomMessageActionsState;
}) {
  if (!actions.canEdit(message) && !actions.canDelete(message)) return null;

  const editing = actions.editingMessageId === message.id;
  const confirmingDelete = actions.confirmingDeleteId === message.id;
  const pending = actions.pendingMessageId === message.id;
  if (!editing && !confirmingDelete) {
    return actions.error?.messageId === message.id ? (
      <p className={styles.error} role="alert">
        {actions.error.message}
      </p>
    ) : null;
  }

  return (
    <div className={styles.root}>
      {editing ? (
        <div className={styles.editor}>
          <label className="visually-hidden" htmlFor={`room-message-edit-${message.id}`}>
            Edit your message
          </label>
          <textarea
            id={`room-message-edit-${message.id}`}
            value={actions.editDraft}
            onChange={(event) => actions.changeEditDraft(event.currentTarget.value)}
            rows={3}
            maxLength={MAX_ROOM_MESSAGE_LENGTH * 2}
            disabled={pending}
            autoFocus
          />
          <div className={styles.editorFooter}>
            <span className="field-hint">
              {Array.from(actions.editDraft).length} / {MAX_ROOM_MESSAGE_LENGTH.toLocaleString()}
            </span>
            <button className="button-secondary" type="button" onClick={actions.cancelEditing} disabled={pending}>
              Cancel
            </button>
            <button
              className="button-primary"
              type="button"
              onClick={() => void actions.saveEdit(message)}
              disabled={pending || !actions.editDraft.trim()}
            >
              {pending ? 'Saving…' : 'Save edit'}
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.confirm} role="group" aria-label="Confirm message deletion">
          <span>Delete this message?</span>
          <button className="button-secondary" type="button" onClick={actions.cancelDelete} disabled={pending}>
            Keep message
          </button>
          <button
            className={styles.deleteConfirm}
            type="button"
            onClick={() => void actions.deleteMessage(message)}
            disabled={pending}
          >
            {pending ? 'Deleting…' : 'Delete message'}
          </button>
        </div>
      )}
      {actions.error?.messageId === message.id ? (
        <p className={styles.error} role="alert">
          {actions.error.message}
        </p>
      ) : null}
    </div>
  );
}
