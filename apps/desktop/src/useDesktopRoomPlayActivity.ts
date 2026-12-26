import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomActivityCommand, RoomActivityKind, RoomActivitySession } from '../../../packages/contracts/room-activities';
import {
  commandDesktopRoomPlayActivity, createDesktopRoomPlayActivity, loadDesktopRoomPlayActivity,
} from './desktop-room-play-activity-client';

function message(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The activity could not be updated. Refresh and try again.';
}

export function useDesktopRoomPlayActivity(roomId: string) {
  const [session, setSession] = useState<RoomActivitySession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  const generation = useRef(0);
  const working = useRef(false);
  const refreshing = useRef(false);
  const latest = useRef<RoomActivitySession | null>(null);
  const notes = useRef<number[]>([]);
  const pianoRunning = useRef(false);
  if (!session) latest.current = null;
  else if (!latest.current || latest.current.id !== session.id || session.revision >= latest.current.revision) latest.current = session;

  const refresh = useCallback(async () => {
    if (working.current || refreshing.current) return;
    refreshing.current = true;
    const version = generation.current;
    try {
      const next = await loadDesktopRoomPlayActivity(roomId);
      if (!mounted.current || version !== generation.current) return;
      setSession((current) => current && next?.id === current.id && next.revision < current.revision ? current : next);
      setError('');
    } catch (cause) {
      if (mounted.current && version === generation.current) setError(message(cause));
    } finally {
      refreshing.current = false;
      if (mounted.current && version === generation.current) setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    mounted.current = true;
    setSession(null);
    setLoading(true);
    setError('');
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 2500);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      mounted.current = false;
      generation.current += 1;
      working.current = false;
      notes.current = [];
      pianoRunning.current = false;
      latest.current = null;
      refreshing.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  async function mutate(action: () => Promise<RoomActivitySession | null>) {
    if (working.current) return false;
    working.current = true;
    const version = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const next = await action();
      if (mounted.current && version === generation.current) setSession(next);
      return true;
    } catch (cause) {
      if (mounted.current && version === generation.current) setError(message(cause));
      return false;
    } finally {
      if (mounted.current && version === generation.current) {
        working.current = false;
        setBusy(false);
      }
    }
  }
  function create(kind: RoomActivityKind) { return mutate(() => createDesktopRoomPlayActivity(roomId, kind)); }
  function command(command: RoomActivityCommand) {
    if (!session) return Promise.resolve(false);
    return mutate(() => commandDesktopRoomPlayActivity(roomId, session.id, session.revision, command));
  }
  async function sendPianoNote(pitch: number) {
    if (!session || session.state?.type !== 'piano' || notes.current.length >= 32 || (working.current && !pianoRunning.current)) return;
    notes.current.push(pitch);
    if (working.current) return;
    working.current = true;
    pianoRunning.current = true;
    const version = ++generation.current;
    const sessionId = session.id;
    setBusy(true);
    setError('');
    try {
      while (notes.current.length && mounted.current && version === generation.current) {
        const note = notes.current.shift()!;
        let current = latest.current;
        if (!current || current.id !== sessionId || current.state?.type !== 'piano') break;
        let next: RoomActivitySession | null;
        try {
          next = await commandDesktopRoomPlayActivity(roomId, current.id, current.revision, { type: 'note', pitch: note });
        } catch {
          current = await loadDesktopRoomPlayActivity(roomId);
          if (!mounted.current || version !== generation.current) return;
          if (!current || current.id !== sessionId || current.state?.type !== 'piano') throw new Error('The piano session ended.');
          next = await commandDesktopRoomPlayActivity(roomId, current.id, current.revision, { type: 'note', pitch: note });
        }
        if (!mounted.current || version !== generation.current) return;
        if (!next || next.id !== sessionId) throw new Error('The piano session ended.');
        latest.current = next;
        setSession(next);
      }
    } catch (cause) {
      notes.current = [];
      if (mounted.current && version === generation.current) setError(message(cause));
    } finally {
      if (mounted.current && version === generation.current) { working.current = false; pianoRunning.current = false; setBusy(false); }
    }
  }
  return { session, loading, busy, error, refresh, create, command, sendPianoNote };
}
