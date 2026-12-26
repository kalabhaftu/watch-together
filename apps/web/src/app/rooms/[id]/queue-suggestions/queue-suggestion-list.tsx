'use client';

import { useState } from 'react';
import type { RoomQueueSuggestion } from '../../../../../../../packages/contracts/room-queue-suggestions';
import type { RoomMember } from '../../../room-contracts';
import { QueueSuggestionListItem } from './queue-suggestion-list-item';
import styles from './room-queue-suggestions.module.css';

const PAGE_SIZE = 10;

export function QueueSuggestionList({ suggestions, members, owner, viewerId, busy, onRemove, onApprove }: {
  suggestions: RoomQueueSuggestion[];
  members: RoomMember[];
  owner: boolean;
  viewerId: string | null;
  busy: boolean;
  onRemove: (id: string) => Promise<boolean>;
  onApprove: (suggestion: RoomQueueSuggestion) => Promise<boolean>;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  return (
    <section className={styles.list} aria-labelledby="suggestions-list-title">
      <h3 id="suggestions-list-title">{owner ? 'Suggestions' : 'Your suggestions'}</h3>
      {!suggestions.length ? <p className={styles.muted}>{owner ? 'No video suggestions yet.' : 'You have no video suggestions yet.'}</p> : (
        <ul className={styles.items}>
          {suggestions.slice(0, limit).map((suggestion) => (
            <QueueSuggestionListItem key={suggestion.id} suggestion={suggestion} owner={owner}
              canRemove={owner || viewerId?.toLowerCase() === suggestion.addedByUserId.toLowerCase()}
              authorName={owner ? members.find((member) => member.userId === suggestion.addedByUserId)?.displayName : undefined}
              busy={busy} onRemove={onRemove} onApprove={onApprove} />
          ))}
        </ul>
      )}
      {suggestions.length > limit && (
        <button className="button-secondary" type="button" onClick={() => setLimit((current) => current + PAGE_SIZE)}>
          Show more
        </button>
      )}
    </section>
  );
}
