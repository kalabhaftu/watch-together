'use client';

import { QueueImportSection } from './queue-import-section';
import { useId, useRef, useState } from 'react';
import { isExternalQueueSourceTitle } from '../../../../../../packages/contracts/external-queue-source';
import { MAX_ROOM_QUEUE_IMPORT_ITEMS, type RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import { readYouTubeSearchQuery, type YouTubeSearchResponse } from '../../../../../../packages/contracts/youtube-search';
import { RoomRequestError } from '../../room-request';
import { searchRoomYouTube } from '../room-youtube-search-client';
import { searchCuratedYouTube } from './youtube-curated-search';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';

type SearchVideo = Extract<YouTubeSearchResponse, { status: 'available' }>['items'][number];

export function YouTubeSearchImport({ roomId, revision, availableSlots, busy, onImport, onPick }: {
  roomId: string;
  revision: number;
  availableSlots: number;
  busy: boolean;
  onImport(request: RoomQueueImportRequest): Promise<void>;
  onPick?(url: string, title: string): void;
}) {
  const inputId = useId();
  const pending = useRef(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<YouTubeSearchResponse | null>(null);
  const [selected, setSelected] = useState<Map<string, SearchVideo>>(() => new Map());
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const limit = Math.min(MAX_ROOM_QUEUE_IMPORT_ITEMS, availableSlots);

  async function search() {
    const input = readYouTubeSearchQuery(query);
    if (!input || pending.current || busy) return;
    pending.current = true;
    setLoading(true);
    setResults(null);
    setSelected(new Map());
    setStatus('');
    try {
      const response = await searchRoomYouTube(roomId, input);
      if (response.status === 'unavailable') {
        setResults(searchCuratedYouTube(input));
        setStatus('Showing curated matches. Global YouTube search is unavailable.');
      } else setResults(response);
    } catch (error) {
      setResults(searchCuratedYouTube(input));
      setStatus(error instanceof RoomRequestError ? `${error.message} Showing curated matches.` : 'Showing curated matches. Global YouTube search is unavailable.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  function toggle(video: SearchVideo) {
    setStatus('');
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(video.videoId)) next.delete(video.videoId);
      else if (next.size < limit) next.set(video.videoId, video);
      return next;
    });
  }

  async function submit() {
    if (pending.current || busy || selected.size === 0 || selected.size > limit) return;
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
    <QueueImportSection label="Search YouTube">
      <form onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <label htmlFor={inputId}>Video keywords</label>
        <input id={inputId} className="youtube-keyword-input" placeholder="Search videos by title or keyword" value={query} maxLength={400} autoComplete="off" disabled={busy || loading}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setResults(null);
            setSelected(new Map());
            setStatus('');
          }} />
        <button className="button-secondary" type="submit" disabled={busy || loading || !readYouTubeSearchQuery(query)}>
          {loading ? 'Loading…' : 'Search'}
        </button>
      </form>
      {results?.status === 'available' && (results.items.length === 0 ? <p>No videos found.</p> : (
        <ul aria-label="YouTube search results">
          {results.items.map((video) => (
            <li key={video.videoId}>
              {onPick ? (
                <button className="youtube-result-card" type="button" disabled={busy || loading}
                  onClick={() => onPick(`https://www.youtube.com/watch?v=${video.videoId}`, video.title)}>
                  <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="eager"
                    referrerPolicy="no-referrer" width={112} height={63} />
                  <span><strong>{video.title}</strong>{video.channelTitle && <small>{video.channelTitle}</small>}</span>
                </button>
              ) : <label className="youtube-result-card">
                <input type="checkbox" checked={selected.has(video.videoId)}
                  disabled={busy || loading || (!selected.has(video.videoId) && selected.size >= limit)}
                  onChange={() => toggle(video)} />
                {/* Search results are explicitly requested from YouTube. */}
                <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="eager"
                  referrerPolicy="no-referrer" width={112} height={63} />
                <span><strong>{video.title}</strong>{video.channelTitle && <small>{video.channelTitle}</small>}</span>
              </label>}
            </li>
          ))}
        </ul>
      ))}
      {selected.size > limit ? <p role="status">The queue no longer has space for all selected videos.</p> : null}
      {selected.size > 0 ? <>
        <button className="button-secondary" type="button" disabled={busy || loading || selected.size > limit}
          onClick={() => void submit()}>Add {selected.size} {selected.size === 1 ? 'video' : 'videos'} to queue</button>
        <button className="button-secondary" type="button" disabled={busy || loading}
          onClick={() => { setSelected(new Map()); setStatus(''); }}>Clear selection</button>
      </> : null}
      {status ? <p className="form-message" role="status">{status}</p> : null}
    </QueueImportSection>
  );
}
