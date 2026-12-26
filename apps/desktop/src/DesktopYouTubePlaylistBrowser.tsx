import { useEffect, useRef, useState } from 'react';
import type { RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';
import { youtubePlaylistIdFromUrl, type YouTubePlaylistPage } from '../../../packages/contracts/youtube-playlist';
import { browseDesktopYouTubePlaylist } from './desktop-youtube-playlist-client';
import { DesktopYouTubeQueueSelection } from './DesktopYouTubeQueueSelection';

type Video = { videoId: string; title: string };
const MAX_BROWSED_VIDEOS = 200;
const MAX_BROWSED_PAGES = 10;

export function DesktopYouTubePlaylistBrowser({ roomId, revision, availableSlots, busy, onImport }: {
  roomId: string;
  revision: number;
  availableSlots: number;
  busy: boolean;
  onImport(request: RoomQueueImportRequest): Promise<boolean>;
}) {
  const [input, setInput] = useState('');
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const generation = useRef(0);
  const visitedTokens = useRef(new Set<string>());
  useEffect(() => () => { generation.current++; }, []);

  async function load(id: string, token?: string) {
    const request = ++generation.current;
    setLoading(true);
    setMessage('');
    try {
      const page: YouTubePlaylistPage = await browseDesktopYouTubePlaylist(roomId, id, token);
      if (request !== generation.current) return;
      if (page.status === 'unavailable') {
        setMessage(page.reason === 'not-configured' ? 'YouTube playlist browsing is not configured.'
          : page.reason === 'not-found' ? 'This playlist is unavailable or private.' : 'YouTube playlist browsing is temporarily unavailable.');
        return;
      }
      setPlaylistId(id);
      setPages((count) => token ? count + 1 : 1);
      if (token) visitedTokens.current.add(token);
      setVideos((previous) => {
        const combined = token ? [...previous, ...page.items] : page.items;
        return combined.filter((video, index) => combined.findIndex((item) => item.videoId === video.videoId) === index).slice(0, MAX_BROWSED_VIDEOS);
      });
      setNextToken(page.nextPageToken && !visitedTokens.current.has(page.nextPageToken) ? page.nextPageToken : null);
      if (!page.items.length) setMessage('No available videos were returned on this page.');
    } catch {
      if (request === generation.current) setMessage('Could not load the playlist. Check your connection and try again later.');
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  function browse() {
    const id = youtubePlaylistIdFromUrl(input.trim());
    if (!id) { setMessage('Enter a YouTube playlist URL or playlist ID.'); return; }
    visitedTokens.current.clear();
    setPlaylistId(null); setVideos([]); setNextToken(null); setPages(0);
    void load(id);
  }

  return <details className="room-settings-form">
    <summary>Browse YouTube playlist</summary>
    <label className="field-label" htmlFor="desktop-youtube-playlist">Playlist URL or ID</label>
    <input id="desktop-youtube-playlist" value={input} maxLength={2048} disabled={loading || busy}
      onChange={(event) => setInput(event.currentTarget.value)} />
    <button className="secondary-button" type="button" disabled={loading || busy || !input.trim()} onClick={browse}>
      {loading ? 'Loading…' : 'Browse playlist'}
    </button>
    {playlistId && <>
      {pages >= MAX_BROWSED_PAGES && nextToken && <p>Showing up to {MAX_BROWSED_PAGES} pages. Start another browse to refresh.</p>}
      <DesktopYouTubeQueueSelection key={playlistId} videos={videos} revision={revision} availableSlots={availableSlots}
        busy={busy || loading} onImport={onImport} />
      {nextToken && pages < MAX_BROWSED_PAGES && <button className="secondary-button" type="button" disabled={loading || busy}
        onClick={() => void load(playlistId, nextToken)}>Load more</button>}
    </>}
    {message && <p role="status">{message}</p>}
  </details>;
}
