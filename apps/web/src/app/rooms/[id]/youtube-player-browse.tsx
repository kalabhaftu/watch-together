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
import { youtubeDiscovery } from '../../../../../../packages/media-catalog/youtube-discovery';
import { searchCuratedYouTube } from './youtube-curated-search';
import { PlayerBrowseHeader } from './player-browse-header';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';

type Video = Extract<YouTubeSearchResponse, { status: 'available' }>['items'][number];

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function YouTubePlayerBrowse({ roomId, busy, message, onClose, onPlay, queueMode = false, revision, availableSlots, onImport, initialQuery = '' }: {
  roomId: string; busy: boolean; message: string; queueMode?: boolean;
  revision: number; availableSlots: number; initialQuery?: string;
  onClose(): void; onPlay(url: string, title: string): void;
  onImport(request: RoomQueueImportRequest): Promise<void>;
}) {
  const [view, setView] = useState<'discover' | 'popular' | 'results' | 'playlist' | 'search' | 'links'>('discover');
  const [topic, setTopic] = useState('All');
  const [discoveryOrder, setDiscoveryOrder] = useState<ReadonlyArray<(typeof youtubeDiscovery)[number]>>(youtubeDiscovery);
  const [query, setQuery] = useState(initialQuery);
  const searchForm = useRef<HTMLFormElement>(null);
  const initialSearchStarted = useRef(false);
  const [items, setItems] = useState<Video[]>([]);
  const [heading, setHeading] = useState('Discover videos');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const [feedAttempt, setFeedAttempt] = useState(0);

  // Keep the server and first client render identical, then vary the feed per visit.
  useEffect(() => { setDiscoveryOrder(shuffled(youtubeDiscovery)); }, []);
  useEffect(() => {
    if (initialQuery && !initialSearchStarted.current && searchForm.current) {
      initialSearchStarted.current = true;
      searchForm.current.requestSubmit();
    }
  }, [initialQuery]);

  useEffect(() => {
    if (view !== 'popular') return;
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
  }, [roomId, feedAttempt, view]);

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
    const local = searchCuratedYouTube(input).items;
    setView('results'); setLoading(true); setError(''); setItems([...local]); setHeading('Search results');
    try {
      const result = await searchRoomYouTube(roomId, input);
      if (sequence !== request.current) return;
      if (result.status === 'available') setItems(result.items);
      else setError(result.reason === 'not-configured'
        ? 'Showing curated matches. Global YouTube search requires a configured Data API key.'
        : 'Global YouTube search is unavailable. Curated matches are shown.');
    } catch (cause) {
      if (sequence === request.current) setError(cause instanceof Error ? cause.message : 'Search failed.');
    } finally {
      if (sequence === request.current) setLoading(false);
    }
  }

  return <section className="youtube-player-browse" aria-label="Browse YouTube in the player">
    <PlayerBrowseHeader title="YouTube" onBack={onClose} search={
      (view === 'discover' || view === 'popular' || view === 'results') && <form ref={searchForm} className="youtube-player-search" onSubmit={search}>
        <input className="workspace-search-input" aria-label="Search YouTube or paste a video link" type="search" placeholder="Search YouTube or paste a link"
          value={query} maxLength={2048} onChange={event => setQuery(event.target.value)} />
        <button type="submit" disabled={!query.trim() || loading || busy}>
          {youtubeVideoIdFromUrl(query.trim()) ? queueMode ? 'Queue' : 'Play' : 'Search'}
        </button>
      </form>
    } />
    <div className="queue-import-tabs" role="group" aria-label="YouTube browsing options">
      <button type="button" aria-pressed={view === 'discover'} onClick={() => {
        setView('discover'); setHeading('Discover videos'); setQuery(''); setError(''); setLoading(false);
      }}><HugeiconsIcon icon={PlayIcon} size={16} aria-hidden /> Discover</button>
      <button type="button" aria-pressed={view === 'popular'} onClick={() => {
        setView('popular'); setHeading('Popular on YouTube'); setQuery(''); setFeedAttempt(n => n + 1);
      }}>Popular</button>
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
    {(view === 'discover' || view === 'popular' || view === 'results') && <>
    {error && <p role="status">{error} <button type="button" onClick={() => {
        if (view === 'popular') setFeedAttempt(n => n + 1);
        else { setView('discover'); setError(''); }
    }}><HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={16} aria-hidden /> {view === 'popular' ? 'Retry popular' : 'Browse curated videos'}</button></p>}
    {message && <p role="status">{message}</p>}
    <div className="youtube-browse-heading">
      <h3>{view === 'discover' ? 'Explore curated channels' : heading}</h3>
      {view === 'discover' && <button type="button" onClick={() => setDiscoveryOrder(shuffled(youtubeDiscovery))}>
        <HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={16} aria-hidden /> Shuffle
      </button>}
    </div>
    {view === 'discover' && <div className="queue-import-tabs" role="group" aria-label="Discovery topics">
      {['All', ...new Set(youtubeDiscovery.map(video => video.topic))].map(label =>
        <button key={label} type="button" aria-pressed={topic === label} onClick={() => setTopic(label)}>{label}</button>)}
    </div>}
    {queueMode && <p>Choose a video to add to the queue.</p>}
    {(view !== 'discover' && loading) ? <p role="status">Loading videos…</p> : (view === 'discover' ? discoveryOrder.filter(video => topic === 'All' || video.topic === topic) : items).length ? <ul className="youtube-discovery-results">
      {(view === 'discover' ? discoveryOrder.filter(video => topic === 'All' || video.topic === topic) : items).map(video => <li key={video.videoId}>
        <button type="button" disabled={busy} onClick={() => {
          const url = youtubeWatchUrlFromVideoId(video.videoId);
          if (url) onPlay(url, video.title);
        }}>
          <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="lazy" />
          <span><strong>{video.title}</strong>{video.channelTitle && <small>{video.channelTitle}</small>}</span>
        </button>
      </li>)}
    </ul> : !error && <p>No videos found.</p>}
    </>}
  </section>;
}
