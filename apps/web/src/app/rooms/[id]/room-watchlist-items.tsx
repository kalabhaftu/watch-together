'use client';

import { readTmdbCatalogLink } from '../../../../../../packages/contracts/discovery';
import type { RoomMember } from '../../room-contracts';
import type { RoomWatchlistItem } from './watchlist-client';

function timeLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently';
}

export function RoomWatchlistItems({
  items,
  members,
  userId,
  isOwner,
  itemAction,
  onRemove,
  onAddToQueue,
}: {
  items: RoomWatchlistItem[];
  members: RoomMember[];
  userId: string | null;
  isOwner: boolean;
  itemAction: string | null;
  onRemove: (item: RoomWatchlistItem) => void;
  onAddToQueue: (item: RoomWatchlistItem) => void;
}) {
  return (
    <ul className="room-watchlist-list">
      {items.map((item) => {
        const creator = members.find((member) => member.userId === item.addedByUserId);
        const canRemove = isOwner || (userId !== null && item.addedByUserId === userId);
        const catalogLink = readTmdbCatalogLink(item.sourceUrl);
        return (
          <li key={item.id}>
            <div className="room-watchlist-item-copy">
              <strong>{item.title}</strong>
              {catalogLink ? (
                <span className="discovery-catalog-mark">TMDB catalog · metadata only · not playable</span>
              ) : <span className="room-watchlist-source">{new URL(item.sourceUrl).hostname}</span>}
              <span className="room-watchlist-meta">
                {item.addedByUserId === userId ? 'Added by you' : creator ? `Added by ${creator.displayName}` : 'Added by a room member'} · {timeLabel(item.addedAt)}
              </span>
            </div>
            <div className="room-watchlist-actions">
              {catalogLink ? (
                <a className="button-secondary" href={item.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.title} TMDB catalog metadata page in a new tab; not playable media`}>
                  Open catalog
                </a>
              ) : null}
              {isOwner && !catalogLink ? (
                <button className="button-secondary" type="button" onClick={() => onAddToQueue(item)} disabled={itemAction !== null}>
                  {itemAction === `queue:${item.id}` ? 'Adding…' : 'Add to queue'}
                </button>
              ) : null}
              {canRemove ? (
                <button className="text-action" type="button" onClick={() => onRemove(item)} disabled={itemAction !== null} aria-label={`Remove ${item.title} from the watchlist`}>
                  {itemAction === `remove:${item.id}` ? 'Removing…' : 'Remove'}
                </button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
