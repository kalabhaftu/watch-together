'use client';

import { useEffect, useState } from 'react';
import type { SharedBrowserNekoHandle } from './shared-browser-neko-adapter';

export function SharedBrowserAudioControl({ handle }: { handle: SharedBrowserNekoHandle }) {
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => handle.subscribeAudioMuted(setMuted), [handle]);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await handle.setAudioMuted(!muted);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change browser audio.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="button-secondary" type="button" disabled={busy} onClick={() => void toggle()}>
        {muted ? 'Unmute browser audio' : 'Mute browser audio'}
      </button>
      {error ? <p className="fine-print" role="alert">{error}</p> : null}
    </div>
  );
}
