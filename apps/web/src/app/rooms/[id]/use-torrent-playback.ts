'use client';

import { useEffect, useRef, useState } from 'react';
import { RoomTorrentRuntime, type TorrentVideoChoice } from './room-torrent-runtime';
import { readMagnetSource } from '../../../../../../packages/contracts/magnet-source';

type Phase = 'off' | 'connecting' | 'selecting' | 'ready' | 'error';
type PlaybackState = { source: string; phase: Phase; mediaUrl: string | null; error: string; choices?: TorrentVideoChoice[] };

function sameTorrent(a: string, b: string | null): boolean {
  const first = readMagnetSource(a), second = readMagnetSource(b);
  return Boolean(first && second && new URL(first).searchParams.get('xt') === new URL(second).searchParams.get('xt'));
}

export function useTorrentPlayback(sourceUrl: string | null) {
  const [request, setRequest] = useState<{ source: string; attempt: number } | null>(null);
  const [state, setState] = useState<PlaybackState | null>(null);
  const runtimeRef = useRef<RoomTorrentRuntime | null>(null);

  useEffect(() => {
    if (!request) return;
    if (request.source !== sourceUrl) {
      setRequest(sourceUrl && sameTorrent(request.source, sourceUrl)
        ? { source: sourceUrl, attempt: request.attempt + 1 } : null);
      setState(null); return;
    }
    let active = true;
    const source = request.source;
    setState({ source, phase: 'connecting', mediaUrl: null, error: '' });
    const runtime = new RoomTorrentRuntime(source,
      (mediaUrl) => { if (active) setState({ source, phase: 'ready', mediaUrl, error: '' }); },
      (error) => { if (active) setState({ source, phase: 'error', mediaUrl: null, error }); },
      (choices) => { if (active) setState({ source, phase: 'selecting', mediaUrl: null, error: '', choices }); });
    runtimeRef.current = runtime;
    void runtime.start();
    return () => { active = false; runtime.stop(); if (runtimeRef.current === runtime) runtimeRef.current = null; };
  }, [request, sourceUrl]);

  const current = request?.source === sourceUrl && state?.source === sourceUrl ? state : null;
  return {
    phase: current?.phase ?? 'off' as Phase,
    mediaUrl: current?.mediaUrl ?? null,
    error: current?.error ?? '',
    choices: current?.choices ?? [],
    select(index: number) { runtimeRef.current?.select(index); },
    start() { if (sourceUrl) setRequest((previous) => ({ source: sourceUrl, attempt: (previous?.attempt ?? 0) + 1 })); },
    stop() { setRequest(null); setState(null); },
  };
}
