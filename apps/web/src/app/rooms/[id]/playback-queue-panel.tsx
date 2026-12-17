'use client';

import type { FormEvent } from 'react';
import type { RoomQueue } from '../../playback-contracts';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../../../packages/contracts/room-media';

type QueueItemAction = 'remove' | 'move';
type MoveDirection = 'up' | 'down';

type PlaybackQueuePanelProps = {
  roomId: string;
  isOwner: boolean;
  busy: boolean;
  queue: RoomQueue;
  currentQueueItemId: string | null;
  selectedItemId: string;
  sourceUrlInput: string;
  titleInput: string;
  onSourceUrlChange(value: string): void;
  onTitleChange(value: string): void;
  onAddQueueItem(event: FormEvent<HTMLFormElement>): void;
  onLoadSelected(): void;
  onNextItem(): void;
  onSelectItem(itemId: string): void;
  onChangeQueueItem(itemId: string, action: QueueItemAction, direction?: MoveDirection): void;
};

export function PlaybackQueuePanel({
  roomId,
  isOwner,
  busy,
  queue,
  currentQueueItemId,
  selectedItemId,
  sourceUrlInput,
  titleInput,
  onSourceUrlChange,
  onTitleChange,
  onAddQueueItem,
  onLoadSelected,
  onNextItem,
  onSelectItem,
  onChangeQueueItem,
}: PlaybackQueuePanelProps) {
  return (
    <>
      {isOwner ? (
        <form className="media-queue-add" onSubmit={onAddQueueItem}>
          <div className="room-section-heading"><div><h4>Add media link</h4><p>Only add media you are allowed to share. Playback stays with each member’s browser or the official provider player.</p></div></div>
          <label htmlFor={`source-${roomId}`}>HTTPS media or supported YouTube URL</label>
          <input id={`source-${roomId}`} type="url" value={sourceUrlInput} onChange={(event) => onSourceUrlChange(event.currentTarget.value)} placeholder="https://example.com/video.mp4" autoComplete="url" maxLength={2048} required />
          <label htmlFor={`title-${roomId}`}>Title <span className="field-hint">Optional</span></label>
          <input id={`title-${roomId}`} value={titleInput} onChange={(event) => onTitleChange(event.currentTarget.value)} maxLength={120} />
          <div className="media-actions">
            <button className="button-secondary" type="submit" disabled={busy}>Add to queue</button>
            <button className="button-primary" type="button" disabled={busy || !selectedItemId} onClick={onLoadSelected}>Load selected</button>
          </div>
          <p className="fine-print">Supports browser-playable direct URLs, .m3u8 HLS playlists, and recognized YouTube video links through YouTube’s official embed. Other provider pages are not loaded or extracted, and protected media is not bypassed.</p>
        </form>
      ) : null}

      <section className="playback-queue" aria-labelledby={`queue-title-${roomId}`}>
        <div className="room-section-heading">
          <div><h4 id={`queue-title-${roomId}`}>Queue</h4><p>{queue.items.length} {queue.items.length === 1 ? 'item' : 'items'} · ordered by the room owner</p></div>
          {isOwner ? <button className="button-secondary" type="button" onClick={onNextItem} disabled={busy || queue.items.length === 0}>Next</button> : null}
        </div>
        {queue.items.length === 0 ? (
          <p className="room-empty">The queue is empty.</p>
        ) : (
          <ol className="playback-queue-list">
            {queue.items.map((item, index) => (
              <li key={item.id} className={item.id === currentQueueItemId ? 'queue-current' : undefined}>
                <button className="queue-select" type="button" onClick={() => onSelectItem(item.id)} aria-pressed={selectedItemId === item.id}>
                  <span className="queue-index">{item.position + 1}</span>
                  <span className="queue-item-copy">
                    <strong>{item.title}</strong>
                    <span>{roomMediaAssetIdFromPlaybackUrl(item.sourceUrl, roomId) ? 'Shared upload · private room access' : item.sourceUrl}</span>
                  </span>
                  {item.id === currentQueueItemId ? <span className="queue-playing">Current</span> : null}
                </button>
                {isOwner ? (
                  <div className="queue-item-actions" aria-label={`Actions for ${item.title}`}>
                    <button type="button" aria-label={`Move ${item.title} up`} disabled={busy || index === 0} onClick={() => onChangeQueueItem(item.id, 'move', 'up')}>↑</button>
                    <button type="button" aria-label={`Move ${item.title} down`} disabled={busy || index === queue.items.length - 1} onClick={() => onChangeQueueItem(item.id, 'move', 'down')}>↓</button>
                    <button type="button" aria-label={`Remove ${item.title}`} disabled={busy} onClick={() => onChangeQueueItem(item.id, 'remove')}>×</button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
