'use client';

import { useState } from 'react';

export function SubtitleUrlInput({ id, disabled, onSelect }: {
  id: string;
  disabled: boolean;
  onSelect(url: string): Promise<void>;
}) {
  const [url, setUrl] = useState('');
  return (
    <details>
      <summary>Load subtitles from a URL</summary>
      <p>The subtitle server receives a request from this device. It must allow cross-origin requests. The file stays on this device.</p>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!url.trim() || disabled) return;
        const selected = url.trim();
        setUrl('');
        void onSelect(selected);
      }}>
        <label htmlFor={id}>HTTPS .srt or .vtt URL</label>
        <input id={id} type="url" value={url} maxLength={2048} disabled={disabled}
          onChange={(event) => setUrl(event.currentTarget.value)} />
        <button type="submit" disabled={disabled || !url.trim()}>Load subtitles</button>
      </form>
    </details>
  );
}
