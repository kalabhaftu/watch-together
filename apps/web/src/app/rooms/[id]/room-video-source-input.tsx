'use client';

import { useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { PlayIcon, PlusSignIcon, Search01Icon } from '@hugeicons/core-free-icons';
import { readYouTubeSearchQuery, type YouTubeSearchResponse } from '../../../../../../packages/contracts/youtube-search';
import { RoomRequestError } from '../../room-request';
import { searchRoomYouTube } from '../room-youtube-search-client';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';
import { searchCuratedYouTube } from './youtube-curated-search';
import { RoomExampleSourcePicker } from './room-example-source-picker';
import { readMagnetSource } from '../../../../../../packages/contracts/magnet-source';

function isVideoLink(value: string): boolean {
  if (readMagnetSource(value.trim())) return true;
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname);
  } catch { return false; }
}

export function RoomVideoSourceInput({
  roomId, value, title, queueMode, busy, onChange, onTitleChange, onPlay, onAdd,
}: {
  roomId: string; value: string; title: string; queueMode: boolean; busy: boolean;
  onChange(value: string): void; onTitleChange(value: string): void; onPlay(): void; onAdd(): void;
}) {
  const [results, setResults] = useState<YouTubeSearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0);
  const selectedUrl = useRef<string | null>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const link = isVideoLink(value);

  function change(next: string) {
    request.current += 1;
    if (selectedUrl.current && next !== selectedUrl.current) {
      selectedUrl.current = null;
      onTitleChange('');
    }
    setSearching(false);
    setResults(null);
    setNotice('');
    onChange(next);
  }

  function selectSource(url: string, title: string) {
    change(url);
    selectedUrl.current = url;
    onTitleChange(title);
    requestAnimationFrame(() => submitButton.current?.focus());
  }

  async function submit() {
    if (busy || searching) return;
    if (link) { if (queueMode) onAdd(); else onPlay(); return; }
    const query = readYouTubeSearchQuery(value);
    if (!query) { setNotice('Enter a video link or a search of 2–100 characters.'); return; }
    const revision = ++request.current;
    setSearching(true);
    setNotice('');
    setResults(null);
    try {
      const response = await searchRoomYouTube(roomId, query);
      if (revision !== request.current) return;
      if (response.status === 'available') setResults(response);
      else {
        setResults(searchCuratedYouTube(query));
        setNotice(response.reason === 'not-configured'
          ? 'YouTube search is not configured. Showing curated matches.'
          : 'YouTube could not be reached. Showing curated matches.');
      }
    } catch (error) {
      if (revision !== request.current) return;
      setResults(searchCuratedYouTube(query));
      setNotice(error instanceof RoomRequestError && error.status === 429
        ? 'YouTube search limit reached. Showing curated matches. You can still paste a video link.'
        : error instanceof RoomRequestError && error.status === 403
          ? 'Only the room owner can search YouTube here.'
          : 'YouTube search is unavailable. Showing curated matches.');
    } finally {
      if (revision === request.current) setSearching(false);
    }
  }

  return <section className="room-video-source-input" aria-label="Video source">
    <form className="media-queue-add" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label htmlFor={`source-${roomId}`}>Video link or YouTube search</label>
      <div className="queue-entry">
        <input id={`source-${roomId}`} type="text" value={value} onChange={event => change(event.currentTarget.value)}
          placeholder="Paste a video link or search YouTube" autoComplete="off" maxLength={2048} required />
        <button ref={submitButton} className="button-primary" type="submit" disabled={busy || searching || !value.trim()}>
          <HugeiconsIcon icon={link ? queueMode ? PlusSignIcon : PlayIcon : Search01Icon} size={18} aria-hidden />
          {searching ? 'Searching…' : link ? queueMode ? 'Add to queue' : 'Play now' : 'Search'}
        </button>
      </div>
      {link && <>
        <details>
          <summary>Add a title</summary>
          <label className="visually-hidden" htmlFor={`title-${roomId}`}>Title</label>
          <input id={`title-${roomId}`} placeholder="Video title" value={title}
            onChange={event => onTitleChange(event.currentTarget.value)} maxLength={120} />
        </details>
        {!queueMode && <button className="button-secondary queue-add-later" type="button" onClick={onAdd} disabled={busy}>
          <HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden /> Add to queue
        </button>}
      </>}
    </form>
    <RoomExampleSourcePicker disabled={busy || searching} onSelect={selectSource} />
    {notice && <p role="status">{notice}</p>}
    {results?.status === 'available' && (results.items.length ? <ul className="room-video-source-results" aria-label="YouTube search results">
      {results.items.map(video => <li key={video.videoId}>
        <button className="youtube-result-card" type="button" onClick={() => {
          selectSource('https://www.youtube.com/watch?v=' + video.videoId, video.title);
        }}>
          <img src={youtubeThumbnailUrl(video.videoId)} alt="" loading="eager" width={112} height={63} />
          <span><strong>{video.title}</strong>{video.channelTitle && <small>{video.channelTitle}</small>}</span>
        </button>
      </li>)}
    </ul> : <p role="status">{notice ? 'No curated matches. Paste a video link or try another search.' : 'No videos found.'}</p>)}
  </section>;
}
