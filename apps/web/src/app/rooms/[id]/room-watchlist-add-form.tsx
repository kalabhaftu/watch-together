'use client';

import { useState, type FormEvent } from 'react';
import { isSafeWatchlistUrl } from './watchlist-client';

function validTitle(value: string): boolean {
  return Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}

export function RoomWatchlistAddForm({
  itemCount,
  adding,
  onInvalid,
  onAdd,
}: {
  itemCount: number;
  adding: boolean;
  onInvalid: (message: string) => void;
  onAdd: (sourceUrl: string, title?: string) => Promise<boolean>;
}) {
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const isFull = itemCount >= 100;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    const normalizedUrl = sourceUrl.trim();
    const normalizedTitle = title.trim();
    if (!isSafeWatchlistUrl(normalizedUrl)) {
      onInvalid('Use an HTTPS media URL. Local HTTP URLs work only in development.');
      return;
    }
    if (normalizedTitle && !validTitle(normalizedTitle)) {
      onInvalid('Title must be 120 characters or fewer and contain plain text.');
      return;
    }
    if (isFull) {
      onInvalid('This room watchlist is full. Remove an item before adding another.');
      return;
    }

    if (await onAdd(normalizedUrl, normalizedTitle || undefined)) {
      setSourceUrl('');
      setTitle('');
    }
  }

  return (
    <form className="room-watchlist-form" onSubmit={submit}>
      <div>
        <h4>Add to the room watchlist</h4>
        <p>Links are shared with room members. Only playable media suggestions can enter the queue; TMDB catalog links are metadata only and cannot be played.</p>
      </div>
      <label htmlFor="watchlist-url">HTTPS media URL</label>
      <input
        id="watchlist-url"
        type="url"
        value={sourceUrl}
        onChange={(event) => setSourceUrl(event.currentTarget.value)}
        maxLength={2_048}
        placeholder="https://example.com/video.mp4"
        autoComplete="off"
        required
        disabled={adding || isFull}
      />
      <label htmlFor="watchlist-title">Title <span>(optional)</span></label>
      <input
        id="watchlist-title"
        value={title}
        onChange={(event) => setTitle(event.currentTarget.value)}
        maxLength={240}
        placeholder="A title for everyone"
        autoComplete="off"
        disabled={adding || isFull}
      />
      <div className="room-watchlist-submit-row">
        <button className="button-primary" type="submit" disabled={adding || isFull}>
          {adding ? 'Adding…' : 'Add suggestion'}
        </button>
        {isFull ? <span className="fine-print">The room watchlist is full.</span> : null}
      </div>
    </form>
  );
}
