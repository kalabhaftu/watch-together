'use client';

import { useState } from 'react';
import { readYouTubeSearchQuery, type YouTubeSearchResponse } from '../../../../../../packages/contracts/youtube-search';
import { searchRoomYouTube } from '../room-youtube-search-client';
import { searchCuratedYouTube } from './youtube-curated-search';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';

export function CatalogYouTubeSearch({ roomId, onPick, onLink, onClose }: {
  roomId: string; onPick(url: string, title: string): void; onLink(): void; onClose(): void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<YouTubeSearchResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function search() {
    const input = readYouTubeSearchQuery(query);
    if (!input || busy) return;
    setBusy(true); setError(''); setResults(null);
    try {
      const response = await searchRoomYouTube(roomId, input);
      if (response.status === 'unavailable') {
        setResults(searchCuratedYouTube(input));
        setError('Showing curated matches. Global YouTube search is unavailable.');
      } else setResults(response);
    } catch (cause) {
      setResults(searchCuratedYouTube(input));
      setError(cause instanceof Error ? `${cause.message} Showing curated matches.` : 'Showing curated matches. Global YouTube search is unavailable.');
    } finally { setBusy(false); }
  }
  return <section className="catalog-youtube-search" aria-label="Search YouTube">
    <header><h3>YouTube</h3><button type="button" onClick={onClose}>Close</button></header>
    <form onSubmit={event => { event.preventDefault(); void search(); }}>
      <label htmlFor="catalog-youtube-query">Video keywords</label>
      <input id="catalog-youtube-query" className="youtube-keyword-input" placeholder="Search YouTube videos"
        value={query} disabled={busy} onChange={event => setQuery(event.currentTarget.value)} />
      <button className="button-secondary" type="submit" disabled={busy || !readYouTubeSearchQuery(query)}>{busy ? 'Searching…' : 'Search'}</button>
    </form>
    <button className="button-secondary" type="button" onClick={onLink}>Paste a video link</button>
    {error && <p role="status">{error}</p>}
    {results?.status === 'available' && (results.items.length ? <ul>
      {results.items.map(video => <li key={video.videoId}><button className="youtube-result-card" type="button"
        onClick={() => onPick('https://www.youtube.com/watch?v=' + video.videoId, video.title)}>
        <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="eager" width={112} height={63} />
        <span><strong>{video.title}</strong>{video.channelTitle && <small>{video.channelTitle}</small>}</span>
      </button></li>)}
    </ul> : <p>No videos found.</p>)}
  </section>;
}
