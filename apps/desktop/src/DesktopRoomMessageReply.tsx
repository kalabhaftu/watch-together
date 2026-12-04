import {
  MAX_ROOM_MESSAGE_REPLY_EXCERPT,
  type RoomMessage,
  type RoomMessageReplyPreview,
} from '../../../packages/contracts/room-messages';
import './styles/room-message-replies.css';

function excerpt(content: string): string {
  const characters = Array.from(content);
  return characters.length > MAX_ROOM_MESSAGE_REPLY_EXCERPT
    ? `${characters.slice(0, MAX_ROOM_MESSAGE_REPLY_EXCERPT).join('')}…`
    : content;
}

export function DesktopRoomMessageReplyButton({
  message,
  onReply,
}: {
  message: RoomMessage;
  onReply(message: RoomMessage): void;
}) {
  if (message.deletedAt !== null) return null;
  return (
    <button
      className="text-button desktop-room-message-reply-action"
      type="button"
      onClick={() => onReply(message)}
      aria-label={`Reply to ${message.sender.displayName}`}
    >
      Reply
    </button>
  );
}

export function DesktopRoomMessageReplyContext({
  preview,
}: {
  preview: RoomMessageReplyPreview | null;
}) {
  if (!preview) return null;
  return (
    <div className="desktop-room-message-reply-preview" aria-label={`Reply to ${preview.senderDisplayName}`}>
      <strong>{preview.senderDisplayName}</strong>
      <p>{preview.excerpt ?? 'This message is unavailable.'}</p>
    </div>
  );
}

export function DesktopRoomMessageReplyComposerContext({
  target,
  onCancel,
}: {
  target: RoomMessage;
  onCancel(): void;
}) {
  return (
    <div className="desktop-room-message-reply-composer" role="group" aria-label="Replying to message">
      <div>
        <strong>Replying to {target.sender.displayName}</strong>
        <p>{excerpt(target.content)}</p>
      </div>
      <button className="text-button" type="button" onClick={onCancel} aria-label="Cancel reply">
        Cancel
      </button>
    </div>
  );
}
