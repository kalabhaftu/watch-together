import type { DesktopRoomMessageOutboxItem } from './desktop-room-message-outbox';
import './styles/desktop-room-message-outbox.css';

export function DesktopRoomPendingMessages({
  items,
  sendingIds,
  storageMessage,
  disabled,
  onRetry,
  onRemove,
}: {
  items: readonly DesktopRoomMessageOutboxItem[];
  sendingIds: ReadonlySet<string>;
  storageMessage: string;
  disabled: boolean;
  onRetry(clientMessageId: string): void | Promise<void>;
  onRemove(clientMessageId: string): void | Promise<void>;
}) {
  if (items.length === 0 && !storageMessage) return null;

  return (
    <section className="desktop-room-pending" aria-label="Pending room messages">
      <h3>Pending messages ({items.length})</h3>
      <p className="desktop-room-pending-hint">Stored only on this device until the server confirms delivery.</p>
      {storageMessage ? <p className="desktop-room-pending-error" role="status">{storageMessage}</p> : null}
      {items.length ? (
        <ol className="desktop-room-pending-list">
          {items.map((item) => {
            const sending = sendingIds.has(item.clientMessageId);
            const failed = item.state === 'failed';
            return (
              <li key={item.clientMessageId}>
                {item.content ? <p className="desktop-room-pending-content">{item.content}</p> : null}
                {item.attachments.length > 0 ? (
                  <ul className="desktop-room-pending-attachments" aria-label="Queued attachments">
                    {item.attachments.map((attachment) => <li key={attachment.id}>{attachment.fileName}</li>)}
                  </ul>
                ) : null}
                {item.replyToMessageId ? <p className="desktop-room-pending-status">Reply queued</p> : null}
                <p className="desktop-room-pending-status" role="status">
                  {disabled
                    ? 'Not sent · room access is unavailable'
                    : sending
                      ? 'Sending…'
                      : failed
                        ? `Needs attention${item.lastError ? ` · ${item.lastError}` : ''}`
                        : item.lastError
                          ? `Will retry automatically · ${item.lastError}`
                          : item.nextAttemptAt > Date.now()
                            ? 'Waiting to retry automatically'
                            : 'Waiting to send'}
                </p>
                <div className="desktop-room-pending-actions">
                  {!disabled && failed && !sending ? (
                    <button className="text-button" type="button" onClick={() => void onRetry(item.clientMessageId)}>Retry</button>
                  ) : null}
                  {!sending ? (
                    <button className="text-button" type="button" onClick={() => void onRemove(item.clientMessageId)}>Remove</button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
