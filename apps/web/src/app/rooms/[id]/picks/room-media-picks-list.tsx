import { isExternalQueueSourceUrl } from '../../../../../../../packages/contracts/external-queue-source';
import type { RoomMediaPickItem } from '../../../../../../../packages/contracts/room-media-picks';

export function RoomMediaPicksList({ items, canManage, busy, onUse }: {
  items: readonly RoomMediaPickItem[];
  canManage: boolean;
  busy: boolean;
  onUse(item: RoomMediaPickItem): void;
}) {
  if (!items.length) return <p className="room-watchlist-empty">No picks have been selected yet.</p>;
  return (
    <ol className="room-watchlist-list">
      {items.map((item) => {
        const actionable = isExternalQueueSourceUrl(item.sourceUrl, process.env.NODE_ENV === 'development');
        return (
          <li key={item.id}>
            <div className="room-watchlist-item-copy">
              <strong>{item.title}</strong>
              <span className="room-watchlist-source">{new URL(item.sourceUrl).hostname}</span>
              {!actionable ? <span className="fine-print">This item cannot be added to the playback queue.</span> : null}
            </div>
            {actionable ? (
              <div className="room-watchlist-actions">
                <button className="button-secondary" type="button" disabled={busy} onClick={() => onUse(item)}>
                  {canManage ? 'Add to queue' : 'Suggest to queue'}
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
