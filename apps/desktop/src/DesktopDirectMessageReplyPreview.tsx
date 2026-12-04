import type { DirectMessage, DirectMessageReplyPreview as ReplyPreview } from '../../../packages/contracts/direct-messages';
import './styles/desktop-direct-message-replies.css';

export function DesktopDirectMessageReplyPreview({ preview }: { preview: ReplyPreview }) {
  return (
    <blockquote className="desktop-dm-reply-preview">
      <span>Reply to {preview.senderDisplayName} · message {preview.sequence}</span>
      <p>{preview.excerpt ?? 'Message unavailable'}</p>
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
        <p>{Array.from(message.content).slice(0, 160).join('')}</p>
      </div>
      <button className="text-button" type="button" onClick={onClear} aria-label="Cancel reply">Cancel</button>
    </div>
  );
}
