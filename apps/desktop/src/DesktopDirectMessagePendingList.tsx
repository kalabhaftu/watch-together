import type { DesktopDirectMessageOutboxItem } from './desktop-direct-message-outbox';

export function DesktopDirectMessagePendingList({
  items,
  sendingIds,
  storageMessage,
  readOnly = false,
  onRetry,
  onRemove,
}: {
  items: readonly DesktopDirectMessageOutboxItem[];
  sendingIds: ReadonlySet<string>;
  storageMessage: string;
  readOnly?: boolean;
  onRetry(clientMessageId: string): void | Promise<void>;
  onRemove(clientMessageId: string): void | Promise<void>;
}) {
  if (items.length === 0 && !storageMessage) return null;
  return (
    <section className="chat-pending direct-message-pending" aria-label="Pending direct messages">
      <h4>Pending messages ({items.length})</h4>
      <p className="field-hint">{readOnly ? 'These messages remain stored on this device and will not be sent to a deleted account.' : 'Stored only on this device until the server confirms delivery.'}</p>
      {storageMessage ? <p role="status">{storageMessage}</p> : null}
      {items.length ? (
        <ol className="desktop-dm-pending-list">
          {items.map((item) => (
            <li key={item.clientMessageId}>
              {item.replyToMessageId ? <span className="desktop-dm-pending-reply">Reply to an earlier message</span> : null}
              {item.content ? <p>{item.content}</p> : null}
              {item.attachments.length > 0 ? (
                <ul className="desktop-dm-pending-attachments" aria-label="Queued attachments">
                  {item.attachments.map((attachment) => <li key={attachment.id}>{attachment.fileName}</li>)}
                </ul>
              ) : null}
              <div className="desktop-dm-pending-status" role="status">
                {readOnly
                  ? 'Not sent · this conversation is read-only'
                  : sendingIds.has(item.clientMessageId)
                  ? 'Sending…'
                  : item.state === 'failed'
                    ? `Needs attention${item.lastError ? ` · ${item.lastError}` : ''}`
                    : item.lastError
                      ? `Will retry automatically · ${item.lastError}`
                      : item.nextAttemptAt > Date.now()
                        ? 'Waiting to retry automatically'
                        : 'Waiting to send'}
              </div>
              <div className="desktop-dm-pending-actions">
                {!readOnly && item.state === 'failed' && !sendingIds.has(item.clientMessageId) ? (
                  <button className="text-button" type="button" onClick={() => void onRetry(item.clientMessageId)}>Retry</button>
                ) : null}
                {!sendingIds.has(item.clientMessageId) ? (
                  <button className="text-button" type="button" onClick={() => void onRemove(item.clientMessageId)}>Remove</button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
