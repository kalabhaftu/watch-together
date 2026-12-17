import type { DirectMessage, DirectMessageReplyPreview as ReplyPreview } from '../../../packages/contracts/direct-messages';
import './styles/desktop-direct-message-replies.css';

function replyExcerpt(preview: ReplyPreview): string {
  if (preview.excerpt === null) return 'Message unavailable';
  if (preview.excerpt.length > 0) return preview.excerpt;
  return preview.attachmentCount > 0
    ? `📎 ${preview.attachmentCount} ${preview.attachmentCount === 1 ? 'attachment' : 'attachments'}`
    : 'No message text';
}

export function DesktopDirectMessageReplyPreview({ preview }: { preview: ReplyPreview }) {
  return (
    <blockquote className="desktop-dm-reply-preview">
      <span>Reply to {preview.senderDisplayName} · message {preview.sequence}</span>
      <p>{replyExcerpt(preview)}</p>
    </blockquote>
  );
}

export function DesktopDirectMessageReplyContext({ message, onClear }: {
  message: DirectMessage;
  onClear(): void;
}) {
  return (
    <div className="desktop-dm-reply-context" role="status" aria-live="polite">
      <div>
        <strong>Replying to {message.sender.displayName} · message {message.sequence}</strong>
        <p>{Array.from(message.content).slice(0, 160).join('') || (message.attachments.length > 0
          ? `📎 ${message.attachments.length} ${message.attachments.length === 1 ? 'attachment' : 'attachments'}`
          : 'No message text')}</p>
      </div>
      <button className="text-button" type="button" onClick={onClear} aria-label="Cancel reply">Cancel</button>
    </div>
  );
}
