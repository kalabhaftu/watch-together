'use client';

import { useState } from 'react';
import type { TorrentVideoChoice } from './room-torrent-runtime';

const PAGE_SIZE = 25;

export function RoomTorrentVideoPicker({ choices, onSelect, onShare }: {
  choices: TorrentVideoChoice[];
  onSelect(index: number): void;
  onShare?: (index: number) => Promise<boolean>;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const filtered = choices.filter((choice) => choice.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  async function share(index: number) {
    if (!onShare || sharing) return;
    setSharing(true); setError('');
    try { if (!await onShare(index)) setError('Could not set the room video. Try again.'); }
    catch { setError('Could not set the room video. Try again.'); }
    finally { setSharing(false); }
  }
  return <div className="torrent-video-picker">
    <p>Choose a video for this device.{onShare ? ' The room owner can also set the video for everyone.' : ''}</p>
    <label>Find a video <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
    <ul>
      {filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((choice) => <li key={choice.index}>
        <span>{choice.name} · {(choice.bytes / 1024 ** 2).toFixed(1)} MiB</span>{' '}
        <button type="button" className="button-secondary" aria-label={`Play ${choice.name} here`} disabled={sharing} onClick={() => onSelect(choice.index)}>Play here</button>{' '}
        {onShare ? <button type="button" className="button-secondary" aria-label={`Set ${choice.name} for the room`} disabled={sharing} onClick={() => void share(choice.index)}>Set for room</button> : null}
      </li>)}
    </ul>
    {!filtered.length ? <p>No matching videos.</p> : null}
    {lastPage > 0 ? <div>
      <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>{' '}
      <span>Page {currentPage + 1} of {lastPage + 1}</span>{' '}
      <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
    </div> : null}
    {error ? <p role="alert">{error}</p> : null}
  </div>;
}
