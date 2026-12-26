'use client';

import type { DirectMessageOutboxItem } from './direct-message-outbox';

function retryLabel(nextAttemptAt: number): string {
  const seconds = Math.max(1, Math.ceil((nextAttemptAt - Date.now()) / 1_000));
  return `Retrying in ${seconds}s`;
}

export function DirectMessagePendingList({
  items,
  sendingIds,
  storageMessage,
  readOnly = false,
  onRetry,
  onRemove,
}: {
  items: readonly DirectMessageOutboxItem[];
  sendingIds: ReadonlySet<string>;
  storageMessage: string;
  readOnly?: boolean;
  onRetry(clientMessageId: string): void | Promise<void>;
  onRemove(clientMessageId: string): void | Promise<void>;
}) {
  if (items.length === 0 && !storageMessage) return null;
  return (
    <section className="chat-pending direct-message-pending" aria-label="Pending direct messages">
      {readOnly && <p className="field-hint">Drafts stay on this device while this conversation is read-only.</p>}
      {storageMessage ? <p role="status">{storageMessage}</p> : null}
      {items.length ? (
        <ol className="chat-pending-list">
          {items.map((item) => (
            <li key={item.clientMessageId} data-compact={
                !readOnly && (sendingIds.has(item.clientMessageId) ||
                  (item.state !== 'failed' && !item.lastError && item.nextAttemptAt <= Date.now()))
              }>
              {item.replyToMessageId ? <p className="field-hint">Reply queued</p> : null}
              {item.content ? <p>{item.content}</p> : null}
              {item.attachments.length > 0 ? (
                <p className="field-hint">
                  Files: {item.attachments.map((attachment) => attachment.fileName).join(', ')}
                </p>
              ) : null}
              <div className="chat-pending-status" role="status">
                {readOnly
                  ? 'Not sent · this conversation is read-only'
                  : sendingIds.has(item.clientMessageId)
                    ? 'Sending…'
                    : item.state === 'failed'
                      ? `Needs attention${item.lastError ? ` · ${item.lastError}` : ''}`
                      : item.lastError
                        ? `Will retry automatically · ${item.lastError}`
                        : item.nextAttemptAt > Date.now()
                          ? retryLabel(item.nextAttemptAt)
                          : 'Queued'}
              </div>
              <div className="chat-pending-actions">
                {!readOnly && item.state === 'failed' && !sendingIds.has(item.clientMessageId) ? (
                  <button className="text-button" type="button" onClick={() => void onRetry(item.clientMessageId)}>
                    Retry
                  </button>
                ) : null}
                {!sendingIds.has(item.clientMessageId) ? (
                  <button className="text-button" type="button" onClick={() => void onRemove(item.clientMessageId)}>
                    Remove
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
