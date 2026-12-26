import { MAX_ROOM_MESSAGE_LENGTH, type RoomMessage } from '../../../packages/contracts/room-messages';
import type { useDesktopRoomMessageMutations } from './useDesktopRoomMessageMutations';
import './styles/room-message-actions.css';

type MessageActions = ReturnType<typeof useDesktopRoomMessageMutations>;

export function DesktopRoomMessageActions({ message, actions }: {
  message: RoomMessage;
  actions: MessageActions;
}) {
  const canEdit = actions.canEdit(message);
  const canDelete = actions.canDelete(message);
  if (!canEdit && !canDelete) return null;

  const editing = actions.editingMessageId === message.id;
  const confirmingDelete = actions.confirmingDeleteId === message.id;
  const pending = actions.pendingMessageId === message.id;

  return (
    <div className="desktop-room-message-actions">
      {editing ? (
        <div className="desktop-room-message-editor">
          <label className="sr-only" htmlFor={`desktop-room-message-edit-${message.id}`}>Edit your message</label>
          <textarea
            id={`desktop-room-message-edit-${message.id}`}
            value={actions.editDraft}
            onChange={(event) => actions.changeEditDraft(event.currentTarget.value)}
            maxLength={MAX_ROOM_MESSAGE_LENGTH * 2}
            rows={3}
            disabled={pending}
          />
          <div className="desktop-room-message-action-footer">
            <span>{Array.from(actions.editDraft).length} / {MAX_ROOM_MESSAGE_LENGTH.toLocaleString()}</span>
            <button className="text-button" type="button" onClick={actions.cancelEditing} disabled={pending}>Cancel</button>
            <button className="text-button" type="button" onClick={() => void actions.saveEdit(message)} disabled={pending || !actions.editDraft.trim()}>
              {pending ? 'Saving…' : 'Save edit'}
            </button>
          </div>
        </div>
      ) : confirmingDelete ? (
        <div className="desktop-room-message-confirm" role="group" aria-label="Confirm message deletion">
          <span>Delete this message?</span>
          <button className="text-button" type="button" onClick={actions.cancelDelete} disabled={pending}>Keep message</button>
          <button className="text-button" type="button" onClick={() => void actions.deleteMessage(message)} disabled={pending}>
            {pending ? 'Deleting…' : 'Delete message'}
          </button>
        </div>
      ) : (
        <div className="desktop-room-message-action-buttons">
          {canEdit ? <button className="text-button" type="button" onClick={() => actions.startEditing(message)} disabled={pending} aria-label="Edit message">Edit</button> : null}
          {canDelete ? <button className="text-button" type="button" onClick={() => actions.requestDelete(message)} disabled={pending} aria-label="Delete message">Delete</button> : null}
        </div>
      )}
      {actions.error?.messageId === message.id ? <p className="desktop-room-message-action-error" role="alert">{actions.error.message}</p> : null}
    </div>
  );
}
