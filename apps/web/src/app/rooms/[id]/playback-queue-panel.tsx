'use client';

import { useState } from 'react';
import { CatalogYouTubeSearch } from './catalog-youtube-search';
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
import { readLocalFileQueueReference } from '../../../../../../packages/contracts/room-playback';
import type { RoomQueue } from '../../playback-contracts';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../../../packages/contracts/room-media';
import type { RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import { QueueUrlImport } from './queue-url-import';
import { YouTubePlaylistImport } from './youtube-playlist-import';
import { YouTubeSearchImport } from './youtube-search-import';

type QueueItemAction = 'remove' | 'move';
type MoveDirection = 'up' | 'down';

type PlaybackQueuePanelProps = {
  roomId: string;
  isOwner: boolean;
  busy: boolean;
  queue: RoomQueue;
  view: 'link' | 'queue';
  queueMode?: boolean;
  currentQueueItemId: string | null;
  sourceUrlInput: string;
  titleInput: string;
  onSourceUrlChange(value: string): void;
  onTitleChange(value: string): void;
  onPlayLink(): void;
  onAddQueueItem(): void;
  onImportQueue(request: RoomQueueImportRequest): Promise<void>;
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
  queueMode = false,
  currentQueueItemId,
  sourceUrlInput,
  titleInput,
  onSourceUrlChange,
  onTitleChange,
  onPlayLink,
  onAddQueueItem,
  onImportQueue,
  onLoadItem,
  onNextItem,
  onChangeQueueItem,
}: PlaybackQueuePanelProps) {
  const [showSearch, setShowSearch] = useState(false);
  const [importMode, setImportMode] = useState<'links' | 'search' | 'playlist'>('links');
  return (
    <div className="queue-sheet">
      {isOwner && view === 'link' ? (
        <form
          className="media-queue-add"
          onSubmit={(event) => {
            event.preventDefault();
            if (queueMode) onAddQueueItem();
            else onPlayLink();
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
            <button className="button-primary" type="submit" disabled={busy}>
              <HugeiconsIcon icon={queueMode ? PlusSignIcon : PlayIcon} size={18} aria-hidden />
              {queueMode ? 'Add to queue' : 'Play now'}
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
          {!queueMode ? (
            <button className="button-secondary queue-add-later" type="button" onClick={onAddQueueItem} disabled={busy}>
              <HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden /> Add to queue
            </button>
          ) : null}
        </form>
      ) : null}

      {isOwner && view === 'link' && <div className="queue-import-tools">
        <button className="button-secondary" type="button" aria-expanded={showSearch}
          onClick={() => setShowSearch(!showSearch)}>{showSearch ? 'Hide YouTube search' : 'Search YouTube'}</button>
        {showSearch && <CatalogYouTubeSearch roomId={roomId} onClose={() => setShowSearch(false)}
          onLink={() => setShowSearch(false)} onPick={(url, title) => {
            onSourceUrlChange(url); onTitleChange(title); setShowSearch(false);
          }} />}
      </div>}
      {view === 'queue' && (
        <section className="playback-queue" aria-label="Queued videos">
          {isOwner ? (
            <>
              <div className="queue-import-tools">
                <div className="queue-import-tabs" role="group" aria-label="Add videos">
                  {(['links', 'search', 'playlist'] as const).map(mode => (
                    <button key={mode} type="button" aria-pressed={importMode === mode} onClick={() => setImportMode(mode)}>
                      {mode === 'links' ? 'Links' : mode === 'search' ? 'Search YouTube' : 'YouTube playlist'}
                    </button>
                  ))}
                </div>
                {importMode === 'links' && <QueueUrlImport revision={queue.revision}
                  availableSlots={Math.max(0, 100 - queue.items.length)} busy={busy} onImport={onImportQueue} />}
                {importMode === 'playlist' && <YouTubePlaylistImport roomId={roomId} revision={queue.revision}
                  availableSlots={Math.max(0, 100 - queue.items.length)} busy={busy} onImport={onImportQueue} />}
                {importMode === 'search' && <YouTubeSearchImport roomId={roomId} revision={queue.revision}
                  availableSlots={Math.max(0, 100 - queue.items.length)} busy={busy} onImport={onImportQueue} />}
              </div>
            </>
          ) : null}
          {isOwner && queue.items.length > 0 ? (
            <div className="room-section-heading">
              <button
                className="button-secondary"
                type="button"
                onClick={onNextItem}
                disabled={busy}
              >
                Play next
              </button>
            </div>
          ) : null}
          {queue.items.length === 0 ? (
            <p className="room-empty">No videos queued.</p>
          ) : (
            <ol className="playback-queue-list">
              {queue.items.map((item, index) => {
                const catalog = readTmdbCatalogLink(item.sourceUrl);
                const localFile = readLocalFileQueueReference(item.sourceUrl);
                return (
                  <li key={item.id} className={item.id === currentQueueItemId ? 'queue-current' : undefined}>
                    <div className="queue-select">
                      <span className="queue-index">{item.position + 1}</span>
                      <span className="queue-item-copy">
                        <strong>{item.title}</strong>
                        <span>
                          {localFile
                            ? 'Local video · matching file required'
                            : catalog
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
