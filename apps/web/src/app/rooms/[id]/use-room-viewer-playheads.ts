'use client';

import { useEffect, useRef, useState } from 'react';
import { readRoomViewerPlayheadInput, type RoomViewerPlayheads } from '../../../../../../packages/contracts/room-viewer-playheads';
import { clearRoomViewerPlayhead, readOrPublishRoomViewerPlayheads } from './room-viewer-playheads-client';

const REPORT_INTERVAL_MS = 5_000;

type Options = {
  roomId: string;
  enabled: boolean;
  revision: number | null;
  /** Return the actual position only when this device is playing the current room source. */
  getPositionMs(): number | null;
};

type State = { data: RoomViewerPlayheads | null; status: 'idle' | 'loading' | 'ready' | 'unavailable' };

/** Reporting and viewing are opt-in. Reports expire on the server if cleanup cannot reach it. */
export function useRoomViewerPlayheads(options: Options): State {
  const { roomId, enabled, revision, getPositionMs } = options;
  const latest = useRef(options);
  const cleanup = useRef<Promise<void>>(Promise.resolve());
  const [state, setState] = useState<State>({ data: null, status: 'idle' });

  useEffect(() => { latest.current = { roomId, enabled, revision, getPositionMs }; }, [roomId, enabled, revision, getPositionMs]);

  useEffect(() => {
    if (!enabled) {
      setState({ data: null, status: 'idle' });
      return;
    }
    let stopped = false;
    let published = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: Promise<void> = Promise.resolve();
    setState({ data: null, status: 'loading' });

    async function poll() {
      const current = latest.current;
      if (stopped || !current.enabled || current.roomId !== roomId) return;
      try {
        if (current.revision === null) {
          if (published) { await clearRoomViewerPlayhead(roomId); published = false; }
          if (!stopped) setState({ data: null, status: 'idle' });
          return;
        }
        const positionMs = current.getPositionMs();
        const report = readRoomViewerPlayheadInput({ revision: current.revision, positionMs });
        if (!report && published) { await clearRoomViewerPlayhead(roomId); published = false; }
        if (report) published = true;
        const data = await readOrPublishRoomViewerPlayheads(roomId, report);
        if (!stopped && latest.current.revision === current.revision && data.revision === current.revision) {
          setState({ data, status: 'ready' });
        } else if (!stopped) setState({ data: null, status: 'loading' });
      } catch {
        if (!stopped) setState({ data: null, status: 'unavailable' });
      } finally {
        if (!stopped) timer = setTimeout(start, REPORT_INTERVAL_MS);
      }
    }

    function start() { pending = poll(); }
    void cleanup.current.then(() => { if (!stopped) start(); });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      // Finish any report before clearing it. A new effect waits for this cleanup.
      cleanup.current = pending.then(async () => {
        if (published) await clearRoomViewerPlayhead(roomId).catch(() => undefined);
      });
    };
  }, [roomId, enabled]);

  if (!enabled || revision === null) return { data: null, status: 'idle' };
  if (state.data && (state.data.roomId !== roomId.toLowerCase() || state.data.revision !== revision)) {
    return { data: null, status: 'loading' };
  }
  return state;
}
