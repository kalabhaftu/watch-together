'use client';

import { useState } from 'react';
import { RoomVideoSourceInput } from './room-video-source-input';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowUpRight01Icon,
  ArrowUp01Icon,
  ArrowDown01Icon,
  Delete02Icon,
  PlayIcon,
} from '@hugeicons/core-free-icons';
import { readTmdbCatalogLink } from '../../../../../../packages/contracts/discovery';
import type { RoomQueue } from '../../playback-contracts';
import { QueueItemPreview } from './queue-item-preview';
import { filterRoomQueue } from './room-queue-search';
import { RoomQueueSearchControl } from './room-queue-search-control';
import type { RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import type { RoomQueueMoveDirection } from '../../../../../../packages/contracts/room-queue-move';
import { QueueUrlImport } from './queue-url-import';
import { YouTubePlaylistImport } from './youtube-playlist-import';
import { YouTubeSearchImport } from './youtube-search-import';

type QueueItemAction = 'remove' | 'move';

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
  onChangeQueueItem(itemId: string, action: QueueItemAction, direction?: RoomQueueMoveDirection): void;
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
  const [queueQuery, setQueueQuery] = useState('');
  const visibleQueue = filterRoomQueue(queue.items, queueQuery);
  const [importMode, setImportMode] = useState<'links' | 'search' | 'playlist'>('links');
  return (
    <div className="queue-sheet">
      {isOwner && view === 'link' && <RoomVideoSourceInput
        roomId={roomId} value={sourceUrlInput} title={titleInput} queueMode={queueMode} busy={busy}
        onChange={onSourceUrlChange} onTitleChange={onTitleChange} onPlay={onPlayLink} onAdd={onAddQueueItem}
      />}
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
          {queue.items.length > 0 ? <RoomQueueSearchControl query={queueQuery} count={visibleQueue.length}
            total={queue.items.length} onChange={setQueueQuery} /> : null}
          {queue.items.length === 0 ? (
            <p className="room-empty">No videos queued.</p>
          ) : (
            visibleQueue.length === 0 ? <p className="room-empty">No queued videos match this search.</p> : (
            <ol className="playback-queue-list">
              {visibleQueue.map(({ item, index }) => {
                const catalog = readTmdbCatalogLink(item.sourceUrl);
                return (
                  <li key={item.id} value={index + 1} className={item.id === currentQueueItemId ? 'queue-current' : undefined}>
                    <QueueItemPreview item={item} roomId={roomId} current={item.id === currentQueueItemId} />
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
                          aria-label={`Move ${item.title} to first`}
                          disabled={busy || index === 0}
                          onClick={() => onChangeQueueItem(item.id, 'move', 'first')}
                        >First</button>
                        <button
                          type="button"
                          aria-label={`Move ${item.title} to last`}
                          disabled={busy || index === queue.items.length - 1}
                          onClick={() => onChangeQueueItem(item.id, 'move', 'last')}
                        >Last</button>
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
            )
          )}
        </section>
      )}
    </div>
  );
}
