'use client';

import { useEffect, useState } from 'react';
import { RoomTorrentRuntime } from './room-torrent-runtime';

type Phase = 'off' | 'connecting' | 'ready' | 'error';
type PlaybackState = { source: string; phase: Phase; mediaUrl: string | null; error: string };

export function useTorrentPlayback(sourceUrl: string | null) {
  const [request, setRequest] = useState<{ source: string; attempt: number } | null>(null);
  const [state, setState] = useState<PlaybackState | null>(null);

  useEffect(() => {
    if (!request) return;
    if (request.source !== sourceUrl) { setRequest(null); setState(null); return; }
    let active = true;
    const source = request.source;
    setState({ source, phase: 'connecting', mediaUrl: null, error: '' });
    const runtime = new RoomTorrentRuntime(source,
      (mediaUrl) => { if (active) setState({ source, phase: 'ready', mediaUrl, error: '' }); },
      (error) => { if (active) setState({ source, phase: 'error', mediaUrl: null, error }); });
    void runtime.start();
    return () => { active = false; runtime.stop(); };
  }, [request, sourceUrl]);

  const current = request?.source === sourceUrl && state?.source === sourceUrl ? state : null;
  return {
    phase: current?.phase ?? 'off' as Phase,
    mediaUrl: current?.mediaUrl ?? null,
    error: current?.error ?? '',
    start() { if (sourceUrl) setRequest((previous) => ({ source: sourceUrl, attempt: (previous?.attempt ?? 0) + 1 })); },
    stop() { setRequest(null); setState(null); },
  };
}
