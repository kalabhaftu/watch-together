import type { PlaybackSnapshot, QueueState } from './desktop-playback-contracts';
import type { DesktopQueueMoveDirection } from './desktop-playback-queue-client';
import { DesktopPlaybackQueueItemActions } from './DesktopPlaybackQueueItemActions';
import { DesktopQueueImportForm } from './DesktopQueueImportForm';
import { DesktopYouTubePlaylistBrowser } from './DesktopYouTubePlaylistBrowser';
import { DesktopYouTubeSearch } from './DesktopYouTubeSearch';
import type { RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Shared source'; }
}

type DesktopPlaybackQueueProps = {
  roomId: string;
  queue: QueueState;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  canPlayNext: boolean;
  onPlayNext(): void;
  onPlayItem(itemId: string): void;
  onMoveItem(itemId: string, direction: DesktopQueueMoveDirection): void;
  onRemoveItem(itemId: string): void;
  onImport(request: RoomQueueImportRequest): Promise<boolean>;
};

export function DesktopPlaybackQueue({
  roomId,
  queue,
  playback,
  isOwner,
  busy,
  canPlayNext,
  onPlayNext,
  onPlayItem,
  onMoveItem,
  onRemoveItem,
  onImport,
}: DesktopPlaybackQueueProps) {
  return (
    <section className="desktop-playback-queue" aria-labelledby="desktop-queue-title">
      <div className="desktop-playback-queue-heading">
        <div><h3 id="desktop-queue-title">Room queue <span>{queue.items.length}</span></h3></div>
        {isOwner ? <button className="secondary-button" type="button" onClick={onPlayNext} disabled={busy || !canPlayNext}>{busy ? 'Updating…' : 'Play next'}</button> : null}
      </div>
      {isOwner && <DesktopQueueImportForm revision={queue.revision} busy={busy} onImport={onImport} />}
      {isOwner && <DesktopYouTubePlaylistBrowser roomId={roomId} revision={queue.revision}
        availableSlots={Math.max(0, 100 - queue.items.length)} busy={busy} onImport={onImport} />}
      {isOwner && <DesktopYouTubeSearch roomId={roomId} revision={queue.revision}
        availableSlots={Math.max(0, 100 - queue.items.length)} busy={busy} onImport={onImport} />}
      {queue.items.length ? (
        <ol>
          {queue.items.map((item, index) => (
            <li key={item.id} className={isOwner && item.id === playback?.currentQueueItemId ? 'is-current' : undefined}>
              <span className="desktop-queue-number">{item.position + 1}</span>
              <span className="desktop-queue-copy"><strong>{item.title}</strong><small>{hostLabel(item.sourceUrl)}{item.id === playback?.currentQueueItemId ? ' · Current' : ''}</small></span>
              {isOwner ? <DesktopPlaybackQueueItemActions item={item} busy={busy}
                canMoveUp={index > 0} canMoveDown={index < queue.items.length - 1}
                onPlay={() => onPlayItem(item.id)} onMove={(direction) => onMoveItem(item.id, direction)}
                onRemove={() => onRemoveItem(item.id)} /> : null}
            </li>
          ))}
        </ol>
      ) : <p className="desktop-playback-empty-note">The queue is empty.</p>}
    </section>
  );
}
