'use client';

import { readTmdbCatalogLink } from '../../../../../../packages/contracts/discovery';
import type { RoomMember } from '../../room-contracts';
import type { RoomWatchlistItem } from './watchlist-client';
import { RoomWatchlistTitleEditor } from './room-watchlist-title-editor';
import { WatchlistItemArtwork } from '../../watchlist-item-artwork';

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
  onUpdateTitle,
  onAddToQueue,
}: {
  items: RoomWatchlistItem[];
  members: RoomMember[];
  userId: string | null;
  isOwner: boolean;
  itemAction: string | null;
  onRemove: (item: RoomWatchlistItem) => void;
  onUpdateTitle: (item: RoomWatchlistItem, title: string) => Promise<boolean>;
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
            <a className="watchlist-card-link" href={item.sourceUrl} target="_blank" rel="noopener noreferrer"
              aria-label={`Open ${item.title} in a new tab`}>
            <WatchlistItemArtwork catalog={catalogLink} />
            <span className="room-watchlist-item-copy">
              <strong>{item.title}</strong>
              {catalogLink ? (
                <span className="discovery-catalog-mark">TMDB catalog · metadata only · not playable</span>
              ) : <span className="room-watchlist-source">{new URL(item.sourceUrl).hostname}</span>}
              <span className="room-watchlist-meta">
                {item.addedByUserId === userId ? 'Added by you' : creator ? `Added by ${creator.displayName}` : 'Added by a room member'} · {timeLabel(item.addedAt)}
              </span>
            </span>
            </a>
            <div className="room-watchlist-actions">
              {isOwner && !catalogLink ? (
                <button className="button-secondary" type="button" onClick={() => onAddToQueue(item)} disabled={itemAction !== null}>
                  {itemAction === `queue:${item.id}` ? 'Adding…' : 'Add to queue'}
                </button>
              ) : null}
              {canRemove ? <RoomWatchlistTitleEditor title={item.title} busy={itemAction !== null}
                onSave={(title) => onUpdateTitle(item, title)} /> : null}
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
