import type { PlaybackSnapshot, QueueState } from './desktop-playback-contracts';
import { readTmdbCatalogLink } from '../../../packages/contracts/discovery';

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Shared source'; }
}

type DesktopPlaybackQueueProps = {
  queue: QueueState;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  canPlayNext: boolean;
  onPlayNext(): void;
  onPlayItem(itemId: string): void;
  onRemoveItem(itemId: string): void;
};

export function DesktopPlaybackQueue({
  queue,
  playback,
  isOwner,
  busy,
  canPlayNext,
  onPlayNext,
  onPlayItem,
  onRemoveItem,
}: DesktopPlaybackQueueProps) {
  return (
    <section className="desktop-playback-queue" aria-labelledby="desktop-queue-title">
      <div className="desktop-playback-queue-heading">
        <div><h3 id="desktop-queue-title">Room queue <span>{queue.items.length}</span></h3></div>
        {isOwner ? <button className="secondary-button" type="button" onClick={onPlayNext} disabled={busy || !canPlayNext}>{busy ? 'Updating…' : 'Play next'}</button> : null}
      </div>
      {queue.items.length ? (
        <ol>
          {queue.items.map((item) => (
            <li key={item.id} className={isOwner && item.id === playback?.currentQueueItemId ? 'is-current' : undefined}>
              <span className="desktop-queue-number">{item.position + 1}</span>
              <span className="desktop-queue-copy"><strong>{item.title}</strong><small>{hostLabel(item.sourceUrl)}{item.id === playback?.currentQueueItemId ? ' · Current' : ''}</small></span>
              {isOwner ? <div>
                {readTmdbCatalogLink(item.sourceUrl) ? <small>Catalog details only</small> : (
                  <button className="text-button" type="button" onClick={() => onPlayItem(item.id)} disabled={busy}
                    aria-label={`Play ${item.title} in room`}>Play</button>
                )}
                <button className="text-button" type="button" onClick={() => onRemoveItem(item.id)} disabled={busy}
                  aria-label={`Remove ${item.title} from queue`}>Remove</button>
              </div> : null}
            </li>
          ))}
        </ol>
      ) : <p className="desktop-playback-empty-note">The queue is empty.</p>}
    </section>
  );
}
