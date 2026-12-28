'use client';

import { QueueImportSection } from './queue-import-section';
import { useId, useRef, useState } from 'react';
import { isExternalQueueSourceTitle } from '../../../../../../packages/contracts/external-queue-source';
import { MAX_ROOM_QUEUE_IMPORT_ITEMS, type RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import {
  isYouTubePlaylistId,
  youtubePlaylistIdFromUrl,
  type YouTubePlaylistPage,
} from '../../../../../../packages/contracts/youtube-playlist';
import { RoomRequestError } from '../../room-request';
import { loadRoomYouTubePlaylist } from '../room-youtube-playlist-client';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';

type PlaylistVideo = Extract<YouTubePlaylistPage, { status: 'available' }>['items'][number];

type PlaylistActions = {
  onPick(url: string, title: string): void;
  onImport?: never;
  revision?: never;
  availableSlots?: never;
} | {
  onPick?(url: string, title: string): void;
  revision: number;
  availableSlots: number;
  onImport(request: RoomQueueImportRequest): Promise<void>;
};

export function YouTubePlaylistImport({
  roomId, revision, availableSlots, busy, onImport, onPick,
}: { roomId: string; busy: boolean } & PlaylistActions) {
  const inputId = useId();
  const pending = useRef(false);
  const [input, setInput] = useState('');
  const [page, setPage] = useState<YouTubePlaylistPage | null>(null);
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Map<string, PlaylistVideo>>(() => new Map());
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const limit = Math.min(MAX_ROOM_QUEUE_IMPORT_ITEMS, availableSlots ?? 0);

  async function load(id: string, token: string | null) {
    if (pending.current || busy) return;
    pending.current = true;
    setLoading(true);
    setStatus('');
    try {
      const result = await loadRoomYouTubePlaylist(roomId, id, token);
      setPage(result);
      setPlaylistId(id);
      if (token === null) setSelected(new Map());
      if (result.status === 'unavailable') {
        setStatus(result.reason === 'not-configured' ? 'YouTube browsing is not configured on this server.'
          : result.reason === 'not-found' ? 'This playlist is unavailable or private.'
            : 'YouTube could not provide this playlist. Try again later.');
      }
    } catch (error) {
      setStatus(error instanceof RoomRequestError ? error.message : 'Could not load the playlist.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  function browse() {
    const value = input.trim();
    const id = isYouTubePlaylistId(value) ? value : youtubePlaylistIdFromUrl(value);
    if (!id) {
      setStatus('Enter a YouTube playlist link or playlist ID.');
      return;
    }
    void load(id, null);
  }

  function toggle(video: PlaylistVideo) {
    setStatus('');
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(video.videoId)) next.delete(video.videoId);
      else if (next.size < limit) next.set(video.videoId, video);
      return next;
    });
  }

  async function submit() {
    if (!onImport || revision === undefined || pending.current || busy || selected.size === 0 || selected.size > limit) return;
    pending.current = true;
    setLoading(true);
    setStatus('');
    try {
      await onImport({
        expectedRevision: revision,
        items: [...selected.values()].map(({ videoId, title }) => ({
          sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
          ...(isExternalQueueSourceTitle(title) ? { title } : {}),
        })),
      });
      setSelected(new Map());
      setStatus('Selected videos were added to the queue.');
    } catch (error) {
      setStatus(error instanceof RoomRequestError && error.status === 409
        ? 'The queue changed or is full. Review it before trying again.'
        : !(error instanceof RoomRequestError) || error.status === 0 || error.status >= 500
          ? 'The outcome is uncertain. Check the queue before retrying to avoid duplicates.'
          : error.message);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <QueueImportSection label="Browse a YouTube playlist">
      <label htmlFor={inputId}>Playlist link or ID</label>
      <input
        id={inputId}
        value={input}
        onChange={(event) => {
          setInput(event.currentTarget.value);
          setPage(null);
          setPlaylistId(null);
          setSelected(new Map());
          setStatus('');
        }}
        maxLength={2048}
        autoComplete="off"
        disabled={busy || loading}
      />
      <button className="button-secondary" type="button" disabled={busy || loading || !input.trim()} onClick={browse}>
        {loading ? 'Loading…' : 'Browse playlist'}
      </button>
      {page?.status === 'available' ? (
        <>
          {page.items.length === 0 ? <p>No playable videos on this page.</p> : (
            <ul aria-label="Playlist videos">
              {page.items.map((video) => (
                <li key={video.videoId}>
                  {!onImport && onPick ? (
                    <button className="youtube-result-card" type="button" disabled={busy || loading}
                      onClick={() => onPick(`https://www.youtube.com/watch?v=${video.videoId}`, video.title)}>
                      <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="eager"
                        referrerPolicy="no-referrer" width={112} height={63} />
                      <span><strong>{video.title}</strong></span>
                    </button>
                  ) : (
                    <label className="youtube-result-card">
                      <input type="checkbox" checked={selected.has(video.videoId)}
                        disabled={busy || loading || (!selected.has(video.videoId) && selected.size >= limit)}
                        onChange={() => toggle(video)} />
                      <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="eager"
                        referrerPolicy="no-referrer" width={112} height={63} />
                      <span><strong>{video.title}</strong></span>
                    </label>
                  )}
                  {onImport && onPick && <button type="button" className="playlist-play-button" disabled={busy || loading}
                    onClick={() => onPick(`https://www.youtube.com/watch?v=${video.videoId}`, video.title)}>Play</button>}
                </li>
              ))}
            </ul>
          )}
          {page.nextPageToken && playlistId ? (
            <button className="button-secondary" type="button" disabled={busy || loading}
              onClick={() => void load(playlistId, page.nextPageToken)}>
              Next page
            </button>
          ) : null}
        </>
      ) : null}
      {selected.size > limit ? <p role="status">The queue no longer has space for all selected videos.</p> : null}
      {selected.size > 0 ? (
        <>
          <button className="button-secondary" type="button" disabled={busy || loading || selected.size > limit}
            onClick={() => void submit()}>
            Add {selected.size} {selected.size === 1 ? 'video' : 'videos'} to queue
          </button>
          <button className="button-secondary" type="button" disabled={busy || loading}
            onClick={() => { setSelected(new Map()); setStatus(''); }}>
            Clear selection
          </button>
        </>
      ) : null}
      {status ? <p className="form-message" role="status">{status}</p> : null}
    </QueueImportSection>
  );
}
