'use client';

import { useState } from 'react';
import type { RoomQueueSuggestion } from '../../../../../../../packages/contracts/room-queue-suggestions';
import styles from './room-queue-suggestions.module.css';

export function QueueSuggestionListItem({ suggestion, owner, canRemove, authorName, busy, onRemove, onApprove }: {
  suggestion: RoomQueueSuggestion;
  owner: boolean;
  canRemove: boolean;
  authorName?: string;
  busy: boolean;
  onRemove: (id: string) => Promise<boolean>;
  onApprove: (suggestion: RoomQueueSuggestion) => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  async function remove() {
    if (await onRemove(suggestion.id)) setConfirming(false);
  }
  return (
    <li className={styles.item}>
      <div className={styles.details}>
        <h4>{suggestion.title}</h4>
        <a href={suggestion.sourceUrl} target="_blank" rel="noopener noreferrer">{suggestion.sourceUrl}</a>
        {authorName && <p className={styles.muted}>Suggested by {authorName}</p>}
        <time dateTime={suggestion.createdAt}>
          {new Date(suggestion.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </div>
      <div className={styles.actions}>
        {owner && !confirming && (
          <button className="button-secondary" type="button" disabled={busy}
            aria-label={`Add ${suggestion.title} to queue`} onClick={() => void onApprove(suggestion)}>
            Add to queue
          </button>
        )}
        {canRemove && (confirming ? (
          <div className={styles.confirm}>
            <p>Remove this suggestion?</p>
            <button className="button-secondary" type="button" disabled={busy} onClick={() => void remove()}>
              Remove suggestion
            </button>
            <button className="button-secondary" type="button" disabled={busy} onClick={() => setConfirming(false)}>
              Keep suggestion
            </button>
          </div>
        ) : (
          <button className="button-secondary" type="button" disabled={busy}
            aria-label={`Remove ${suggestion.title}`} onClick={() => setConfirming(true)}>
            Remove
          </button>
        ))}
      </div>
    </li>
  );
}
