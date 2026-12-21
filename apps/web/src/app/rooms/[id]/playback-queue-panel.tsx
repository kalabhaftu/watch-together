'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowUpRight01Icon,
  ArrowUp01Icon,
  ArrowDown01Icon,
  Delete02Icon,
  PlayIcon,
  PlusSignIcon,
} from '@hugeicons/core-free-icons';
import { readTmdbCatalogLink } from '../../../../../../packages/contracts/discovery';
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
  view: 'link' | 'queue';
  currentQueueItemId: string | null;
  sourceUrlInput: string;
  titleInput: string;
  onSourceUrlChange(value: string): void;
  onTitleChange(value: string): void;
  onPlayLink(): void;
  onAddQueueItem(event: FormEvent<HTMLFormElement>): void;
  onLoadItem(id: string): void;
  onNextItem(): void;
  onChangeQueueItem(itemId: string, action: QueueItemAction, direction?: MoveDirection): void;
};

export function PlaybackQueuePanel({
  roomId,
  isOwner,
  busy,
  queue,
  view,
  currentQueueItemId,
  sourceUrlInput,
  titleInput,
  onSourceUrlChange,
  onTitleChange,
  onPlayLink,
  onAddQueueItem,
  onLoadItem,
  onNextItem,
  onChangeQueueItem,
}: PlaybackQueuePanelProps) {
  return (
    <div className="queue-sheet">
      {isOwner && view === 'link' ? (
        <form
          className="media-queue-add"
          onSubmit={(event) => {
            if (
              event.nativeEvent instanceof SubmitEvent &&
              (event.nativeEvent.submitter as HTMLButtonElement | null)?.value === 'queue'
            ) {
              onAddQueueItem(event);
              return;
            }
            event.preventDefault();
            onPlayLink();
          }}
        >
          <label htmlFor={`source-${roomId}`}>Video link</label>
          <div className="queue-entry">
            <input
              id={`source-${roomId}`}
              type="url"
              value={sourceUrlInput}
              onChange={(event) => onSourceUrlChange(event.currentTarget.value)}
              placeholder="Paste a video or YouTube link"
              autoComplete="off"
              maxLength={2048}
              required
            />
            <button className="button-primary" type="submit" value="play" disabled={busy}>
              <HugeiconsIcon icon={PlayIcon} size={18} aria-hidden /> Play now
            </button>
          </div>
          <details>
            <summary>Add a title</summary>
            <label className="visually-hidden" htmlFor={`title-${roomId}`}>
              Title
            </label>
            <input
              id={`title-${roomId}`}
              placeholder="Video title"
              value={titleInput}
              onChange={(event) => onTitleChange(event.currentTarget.value)}
              maxLength={120}
            />
          </details>
          <button className="button-secondary queue-add-later" type="submit" value="queue" disabled={busy}>
            <HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden /> Add to queue
          </button>
          <p className="queue-source-note">
            Playing a YouTube link opens YouTube’s player.{' '}
            <a href="/privacy" target="_blank" rel="noopener noreferrer">
              Privacy details
            </a>
          </p>
        </form>
      ) : null}

      {view === 'queue' && (
        <section className="playback-queue" aria-labelledby={`queue-title-${roomId}`}>
          <div className="room-section-heading">
            <div>
              <h4 id={`queue-title-${roomId}`}>Up next · {queue.items.length}</h4>
            </div>
            {isOwner ? (
              <button
                className="button-secondary"
                type="button"
                onClick={onNextItem}
                disabled={busy || queue.items.length === 0}
              >
                Next
              </button>
            ) : null}
          </div>
          {queue.items.length === 0 ? (
            <p className="room-empty">No videos queued.</p>
          ) : (
            <ol className="playback-queue-list">
              {queue.items.map((item, index) => {
                const catalog = readTmdbCatalogLink(item.sourceUrl);
                return (
                  <li key={item.id} className={item.id === currentQueueItemId ? 'queue-current' : undefined}>
                    <div className="queue-select">
                      <span className="queue-index">{item.position + 1}</span>
                      <span className="queue-item-copy">
                        <strong>{item.title}</strong>
                        <span>
                          {catalog
                            ? 'Catalog details'
                            : roomMediaAssetIdFromPlaybackUrl(item.sourceUrl, roomId)
                              ? 'Shared upload'
                              : item.sourceUrl}
                        </span>
                      </span>
                      {item.id === currentQueueItemId ? <span className="queue-playing">Current</span> : null}
                    </div>
                    {isOwner ? (
                      <div className="queue-item-actions" aria-label={`Actions for ${item.title}`}>
                        {catalog ? (
                          <a
                            className="load-row"
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open details for ${item.title}`}
                          >
                            <HugeiconsIcon icon={ArrowUpRight01Icon} size={17} aria-hidden /> Details
                          </a>
                        ) : (
                          <button
                            className="load-row"
                            type="button"
                            title="Play in room"
                            aria-label={`Play ${item.title} in room`}
                            disabled={busy}
                            onClick={() => onLoadItem(item.id)}
                          >
                            <HugeiconsIcon icon={PlayIcon} size={17} aria-hidden /> Play
                          </button>
                        )}
                        <button
                          type="button"
                          title="Move up"
                          aria-label={`Move ${item.title} up`}
                          disabled={busy || index === 0}
                          onClick={() => onChangeQueueItem(item.id, 'move', 'up')}
                        >
                          <HugeiconsIcon icon={ArrowUp01Icon} size={18} aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${item.title} down`}
                          disabled={busy || index === queue.items.length - 1}
                          onClick={() => onChangeQueueItem(item.id, 'move', 'down')}
                        >
                          <HugeiconsIcon icon={ArrowDown01Icon} size={18} aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.title}`}
                          disabled={busy}
                          onClick={() => onChangeQueueItem(item.id, 'remove')}
                        >
                          <HugeiconsIcon icon={Delete02Icon} size={17} aria-hidden />
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
