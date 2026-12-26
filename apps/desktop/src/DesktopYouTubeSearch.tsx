import { useEffect, useRef, useState } from 'react';
import type { RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';
import { readYouTubeSearchQuery, type YouTubeSearchResponse } from '../../../packages/contracts/youtube-search';
import { searchDesktopYouTube } from './desktop-youtube-search-client';
import { DesktopYouTubeQueueSelection } from './DesktopYouTubeQueueSelection';

export function DesktopYouTubeSearch({ roomId, revision, availableSlots, busy, onImport }: {
  roomId: string;
  revision: number;
  availableSlots: number;
  busy: boolean;
  onImport(request: RoomQueueImportRequest): Promise<boolean>;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Extract<YouTubeSearchResponse, { status: 'available' }>['items'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const generation = useRef(0);
  const searching = useRef(false);
  useEffect(() => () => { generation.current++; }, []);

  async function search() {
    const normalized = readYouTubeSearchQuery(query);
    if (!normalized || searching.current || busy) return;
    const request = ++generation.current;
    searching.current = true;
    setLoading(true); setResults(null); setMessage('');
    try {
      const response = await searchDesktopYouTube(roomId, normalized);
      if (request !== generation.current) return;
      if (response.status === 'unavailable') {
        setMessage(response.reason === 'not-configured' ? 'YouTube search is not configured.' : 'YouTube search is temporarily unavailable.');
      } else {
        setResults(response.items);
        if (!response.items.length) setMessage('No videos found.');
      }
    } catch {
      if (request === generation.current) setMessage('Could not search YouTube. Check your connection and try again later.');
    } finally {
      searching.current = false;
      if (request === generation.current) setLoading(false);
    }
  }

  return <details className="room-settings-form">
    <summary>Search YouTube</summary>
    <form onSubmit={(event) => { event.preventDefault(); void search(); }}>
      <label className="field-label" htmlFor="desktop-youtube-search">Video keywords</label>
      <input id="desktop-youtube-search" value={query} maxLength={400} disabled={loading || busy}
        onChange={(event) => { setQuery(event.currentTarget.value); setResults(null); setMessage(''); }} />
      <button className="secondary-button" type="submit" disabled={loading || busy || !readYouTubeSearchQuery(query)}>
        {loading ? 'Searching…' : 'Search'}
      </button>
    </form>
    {message && <p role="status">{message}</p>}
    {results && results.length > 0 && <DesktopYouTubeQueueSelection videos={results} revision={revision}
      availableSlots={availableSlots} busy={busy || loading} onImport={onImport} />}
  </details>;
}
