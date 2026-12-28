import { readTmdbCatalogLink } from '../../../packages/contracts/discovery';
import type { QueueItem } from './desktop-playback-contracts';
import type { DesktopQueueMoveDirection } from './desktop-playback-queue-client';

export function DesktopPlaybackQueueItemActions({
  item, busy, canMoveUp, canMoveDown, onPlay, onMove, onRemove,
}: {
  item: QueueItem;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onPlay(): void;
  onMove(direction: DesktopQueueMoveDirection): void;
  onRemove(): void;
}) {
  return (
    <div role="group" aria-label={`Actions for ${item.title}`}>
      {readTmdbCatalogLink(item.sourceUrl) ? <small>Catalog details only</small> : (
        <button className="text-button" type="button" onClick={onPlay} disabled={busy}
          aria-label={`Play ${item.title} in room`}>Play</button>
      )}
      <button className="text-button" type="button" onClick={() => onMove('up')} disabled={busy || !canMoveUp}
        aria-label={`Move ${item.title} up`}>Move up</button>
      <button className="text-button" type="button" onClick={() => onMove('down')} disabled={busy || !canMoveDown}
        aria-label={`Move ${item.title} down`}>Move down</button>
      <button className="text-button" type="button" onClick={() => onMove('first')} disabled={busy || !canMoveUp}
        aria-label={`Move ${item.title} to first`}>Move to first</button>
      <button className="text-button" type="button" onClick={() => onMove('last')} disabled={busy || !canMoveDown}
        aria-label={`Move ${item.title} to last`}>Move to last</button>
      <button className="text-button" type="button" onClick={onRemove} disabled={busy}
        aria-label={`Remove ${item.title} from queue`}>Remove</button>
    </div>
  );
}
