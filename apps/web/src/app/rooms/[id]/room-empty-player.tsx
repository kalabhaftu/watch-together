'use client';

import { Film01Icon, Link01Icon, PlayIcon, PlusSignIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState, type FormEvent } from 'react';

export function RoomEmptyPlayer({ isOwner, busy, onAddMedia, onChooseFile, onLoadUrl, message, onResume,
  onInvite }: {
  isOwner: boolean;
  busy: boolean;
  onAddMedia(): void;
  onChooseFile(): void;
  onLoadUrl(url: string): Promise<boolean>;
  message: string;
  onResume?: () => void;
  onInvite?: () => void;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (await onLoadUrl(url.trim())) setUrl('');
    else setError('Enter a valid HTTPS video link or at least two search characters.');
  }
  return (
    <div className="video-empty room-empty-player">
      <span className="video-empty-mark" aria-hidden><HugeiconsIcon icon={Film01Icon} size={22} /></span>
      <strong id="playback-title">{onResume ? 'Video unloaded' : 'Nothing playing yet'}</strong>
      <span>{onResume ? 'The room’s video is unloaded on this device.' : isOwner
        ? 'Search YouTube or paste a link to start watching together.' : 'The room owner can choose what to watch.'}</span>
      {onResume && <button className="button-secondary" type="button" onClick={onResume}>
        <HugeiconsIcon icon={PlayIcon} size={18} aria-hidden /> Resume room video
      </button>}
      {isOwner && <>
        <form className="room-empty-player-form" onSubmit={submit}>
          <label className="room-empty-player-input">
            <HugeiconsIcon icon={Link01Icon} size={18} aria-hidden />
            <input aria-label="Search YouTube or paste a video link" type="text" placeholder="Search YouTube or paste a link" value={url}
              onChange={event => { setUrl(event.currentTarget.value); setError(''); }} disabled={busy} required />
          </label>
          <button className="button-primary" type="submit" disabled={busy || !url.trim()}>
            {/^[a-z][a-z\d+.-]*:\/\//i.test(url.trim()) ? 'Play' : 'Search'}
          </button>
        </form>
        <div className="room-empty-player-actions">
          <button className="button-secondary" type="button" onClick={onChooseFile}>
            <HugeiconsIcon icon={Film01Icon} size={18} aria-hidden /> Stream a file
          </button>
          <button className="button-secondary" type="button" onClick={onAddMedia}>
            <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden /> Add media
          </button>
        </div>
        {onInvite && <button className="room-empty-player-invite" type="button" onClick={onInvite}>
          <HugeiconsIcon icon={Link01Icon} size={16} aria-hidden /> Invite people
        </button>}
        {(message || error) && <span role="status">{error || message}</span>}
      </>}
    </div>
  );
}
