'use client';

import type { RoomMessageOutboxItem } from './room-message-outbox';

function retryLabel(nextAttemptAt: number): string {
  const seconds = Math.max(1, Math.ceil((nextAttemptAt - Date.now()) / 1_000));
  return `Retrying in ${seconds}s`;
}

export function RoomPendingMessages({
  items,
  sendingIds,
  canRetry,
  onRetry,
  onRemove,
}: {
  items: readonly RoomMessageOutboxItem[];
  sendingIds: ReadonlySet<string>;
  canRetry: boolean;
  onRetry(clientMessageId: string): void | Promise<void>;
  onRemove(clientMessageId: string): void | Promise<void>;
}) {
  if (items.length === 0) return null;
  return (
    <section className="chat-pending" aria-label="Pending messages">
      <ol className="chat-pending-list">
        {items.map((item) => (
          <li key={item.clientMessageId} data-compact={
                canRetry && (sendingIds.has(item.clientMessageId) ||
                  (item.state !== 'failed' && !item.lastError && item.nextAttemptAt <= Date.now()))
              }>
            {item.replyToMessageId ? <p className="field-hint">Reply queued</p> : null}
            {item.includePlaybackTime ? <p className="field-hint">With playback time</p> : null}
            {item.content ? <p>{item.content}</p> : null}
            {item.attachments.length > 0 ? (
              <ul aria-label="Attached files">
                {item.attachments.map((attachment) => (
                  <li key={attachment.id}>{attachment.fileName} · {formatFileSize(attachment.sizeBytes)}</li>
                ))}
              </ul>
            ) : null}
            <div className="chat-pending-status" role="status">
              {sendingIds.has(item.clientMessageId)
                ? 'Sending…'
                : item.state === 'failed'
                ? `Needs attention${item.lastError ? ` · ${item.lastError}` : ''}`
                : item.lastError
                  ? `Will retry automatically · ${item.lastError}`
                  : !canRetry ? 'Sending paused until chat is available'
                  : item.nextAttemptAt > Date.now()
                    ? retryLabel(item.nextAttemptAt)
                    : 'Queued'}
            </div>
            <div className="chat-pending-actions">
              {item.state === 'failed' && !sendingIds.has(item.clientMessageId) ? (
                <button className="text-button" type="button" disabled={!canRetry} onClick={() => void onRetry(item.clientMessageId)}>Retry</button>
              ) : null}
              {!sendingIds.has(item.clientMessageId) ? (
                <button className="text-button" type="button" onClick={() => void onRemove(item.clientMessageId)}>Remove</button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function formatFileSize(sizeBytes: number): string {
  return sizeBytes < 1_024
    ? `${sizeBytes} B`
    : `${(sizeBytes / 1_024).toFixed(sizeBytes < 10_240 ? 1 : 0)} KB`;
}
