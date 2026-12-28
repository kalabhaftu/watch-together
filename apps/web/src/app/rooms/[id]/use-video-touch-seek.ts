'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

type TouchStart = { id: number; x: number; y: number; at: number };
type Tap = { side: 'left' | 'right'; at: number };

function seekTarget(video: HTMLVideoElement, offset: number): number | null {
  const position = video.currentTime;
  const ranges = video.seekable;
  if (!Number.isFinite(position) || !Number.isFinite(video.duration) || !ranges.length) return null;
  for (let index = 0; index < ranges.length; index++) {
    const start = ranges.start(index);
    const end = ranges.end(index);
    if (position >= start - 0.1 && position <= end + 0.1) {
      return Math.min(end, Math.max(start, position + offset));
    }
  }
  return null;
}

function clock(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

/** Touch-only seeks are committed once, after the gesture, through the room's authorized command. */
export function useVideoTouchSeek(enabled: boolean, sourceKey: string | null, onSeek: (time: number) => void) {
  const start = useRef<TouchStart | null>(null);
  const lastTap = useRef<Tap | null>(null);
  const timer = useRef<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    start.current = null;
    lastTap.current = null;
    setFeedback(null);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    };
  }, [enabled, sourceKey]);

  const commit = useCallback((video: HTMLVideoElement, offset: number) => {
    const target = seekTarget(video, offset);
    if (target === null || Math.abs(target - video.currentTime) < 0.1) return;
    onSeek(target);
    setFeedback(`Seek to ${clock(target)}`);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = null; setFeedback(null); }, 1_200);
  }, [onSeek]);

  const onPointerDown = useCallback((event: PointerEvent<HTMLVideoElement>) => {
    if (!enabled || event.pointerType !== 'touch' || !event.isPrimary) return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now() };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Pointer may already have ended. */ }
  }, [enabled]);

  const onPointerUp = useCallback((event: PointerEvent<HTMLVideoElement>) => {
    const initial = start.current;
    if (!enabled || !initial || initial.id !== event.pointerId) return;
    start.current = null;
    const dx = event.clientX - initial.x;
    const dy = event.clientY - initial.y;
    const elapsed = performance.now() - initial.at;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5 && elapsed < 1_500) {
      lastTap.current = null;
      commit(event.currentTarget, Math.sign(dx) * Math.min(30, Math.max(5, Math.round(Math.abs(dx) / bounds.width * 60))));
      return;
    }
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12 || elapsed > 250) {
      lastTap.current = null;
      return;
    }
    const fraction = (event.clientX - bounds.left) / bounds.width;
    const side = fraction < 0.4 ? 'left' : fraction > 0.6 ? 'right' : null;
    if (!side) { lastTap.current = null; return; }
    const now = performance.now();
    if (lastTap.current?.side === side && now - lastTap.current.at <= 300) {
      lastTap.current = null;
      commit(event.currentTarget, side === 'left' ? -5 : 5);
    } else lastTap.current = { side, at: now };
  }, [commit, enabled]);

  const onPointerCancel = useCallback(() => { start.current = null; lastTap.current = null; }, []);
  return { feedback, handlers: { onPointerDown, onPointerUp, onPointerCancel } };
}
