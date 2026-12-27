'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, PlayIcon, ArrowReloadHorizontalIcon, Playlist01Icon, Link01Icon } from '@hugeicons/core-free-icons';
import { readYouTubeSearchQuery, type YouTubeSearchResponse } from '../../../../../../packages/contracts/youtube-search';
import { youtubeVideoIdFromUrl, youtubeWatchUrlFromVideoId } from '../../../../../../packages/contracts/youtube-playback';
import { fetchRoomYouTubeFeed, searchRoomYouTube } from '../room-youtube-search-client';
import type { RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import { YouTubePlaylistImport } from './youtube-playlist-import';
import { YouTubeSearchImport } from './youtube-search-import';
import { QueueUrlImport } from './queue-url-import';

type Video = Extract<YouTubeSearchResponse, { status: 'available' }>['items'][number];

function shuffled(items: Video[]): Video[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function YouTubePlayerBrowse({ roomId, busy, message, onClose, onPlay, queueMode = false, revision, availableSlots, onImport }: {
  roomId: string; busy: boolean; message: string; queueMode?: boolean;
  revision: number; availableSlots: number;
  onClose(): void; onPlay(url: string, title: string): void;
  onImport(request: RoomQueueImportRequest): Promise<void>;
}) {
  const [view, setView] = useState<'discover' | 'playlist' | 'search' | 'links'>('discover');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Video[]>([]);
  const [heading, setHeading] = useState('Discover videos');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);
  const [feedAttempt, setFeedAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const sequence = ++request.current;
    setLoading(true);
    setError('');
    void fetchRoomYouTubeFeed(roomId).then(result => {
      if (!active || sequence !== request.current) return;
      if (result.status === 'available') setItems(shuffled(result.items));
      else setError(result.reason === 'not-configured'
        ? 'YouTube discovery is not configured on this server. You can still paste a video link.'
        : 'YouTube discovery is unavailable. You can still paste a video link.');
    }).catch(cause => {
      if (active && sequence === request.current) setError(cause instanceof Error ? cause.message : 'Could not load videos.');
    }).finally(() => {
      if (active && sequence === request.current) setLoading(false);
    });
    return () => { active = false; };
  }, [roomId, feedAttempt]);

  async function search(event: FormEvent) {
    event.preventDefault();
    const videoId = youtubeVideoIdFromUrl(query.trim());
    const url = youtubeWatchUrlFromVideoId(videoId);
    if (url) {
      setError('');
      onPlay(url, 'YouTube video');
      return;
    }
    if (/^https?:\/\//i.test(query.trim())) {
      setError('Enter a valid HTTPS YouTube video link.');
      return;
    }
    const input = readYouTubeSearchQuery(query);
    if (!input) { setError('Enter at least two characters to search.'); return; }
    const sequence = ++request.current;
    setLoading(true); setError(''); setItems([]); setHeading('Search results');
    try {
      const result = await searchRoomYouTube(roomId, input);
      if (sequence !== request.current) return;
      if (result.status === 'available') setItems(result.items);
      else setError('YouTube search is unavailable. You can still paste a video link.');
    } catch (cause) {
      if (sequence === request.current) setError(cause instanceof Error ? cause.message : 'Search failed.');
    } finally {
      if (sequence === request.current) setLoading(false);
    }
  }

  return <section className="youtube-player-browse" aria-label="Browse YouTube in the player">
    <header>
      <strong>YouTube</strong>
      <button type="button" onClick={onClose}>Back to player</button>
    </header>
    <div className="queue-import-tabs" role="group" aria-label="YouTube browsing options">
      <button type="button" aria-pressed={view === 'discover'} onClick={() => {
        setView('discover'); setHeading('Discover videos'); setQuery(''); setFeedAttempt(n => n + 1);
      }}><HugeiconsIcon icon={PlayIcon} size={16} aria-hidden /> Discover</button>
      <button type="button" aria-pressed={view === 'playlist'} onClick={() => setView('playlist')}><HugeiconsIcon icon={Playlist01Icon} size={16} aria-hidden /> Playlist</button>
      <button type="button" aria-pressed={view === 'search'} onClick={() => setView('search')}><HugeiconsIcon icon={Search01Icon} size={16} aria-hidden /> Search</button>
      <button type="button" aria-pressed={view === 'links'} onClick={() => setView('links')}><HugeiconsIcon icon={Link01Icon} size={16} aria-hidden /> Import links</button>
    </div>
    {view === 'playlist' && <div className="youtube-player-import queue-import-tools">
      <YouTubePlaylistImport roomId={roomId} busy={busy} revision={revision} availableSlots={availableSlots}
        onImport={onImport} onPick={queueMode ? undefined : onPlay} />
    </div>}
    {view === 'search' && <div className="youtube-player-import queue-import-tools">
      <YouTubeSearchImport roomId={roomId} busy={busy} revision={revision} availableSlots={availableSlots} onImport={onImport} onPick={queueMode ? undefined : onPlay} />
    </div>}
    {view === 'links' && <div className="youtube-player-import queue-import-tools">
      <QueueUrlImport busy={busy} revision={revision} availableSlots={availableSlots} onImport={onImport} />
    </div>}
    {view === 'discover' && <>
    <form className="youtube-player-search" onSubmit={search}>
      <input aria-label="Search YouTube or paste a video link" type="search" placeholder="Search YouTube or paste a video link"
        value={query} maxLength={2048} onChange={event => setQuery(event.target.value)} />
      <button type="submit" disabled={!query.trim() || loading || busy}>
        {youtubeVideoIdFromUrl(query.trim()) ? 'Play' : 'Search'}
      </button>
    </form>
    {error && <p role="status">{error} <button type="button" onClick={() => {
      setHeading('Discover videos'); setFeedAttempt(n => n + 1);
    }}><HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={16} aria-hidden /> Retry discovery</button></p>}
    {message && <p role="status">{message}</p>}
    <h3>{heading}</h3>
    {queueMode && <p>Choose a video to add to the queue.</p>}
    {loading ? <p role="status">Loading videos…</p> : items.length ? <ul className="youtube-discovery-results">
      {items.map(video => <li key={video.videoId}>
        <button type="button" disabled={busy} onClick={() => {
          const url = youtubeWatchUrlFromVideoId(video.videoId);
          if (url) onPlay(url, video.title);
        }}>
          <img src={`https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" />
          <span><strong>{video.title}</strong>{video.channelTitle && <small>{video.channelTitle}</small>}</span>
        </button>
      </li>)}
    </ul> : !error && <p>No videos found.</p>}
    </>}
  </section>;
}
