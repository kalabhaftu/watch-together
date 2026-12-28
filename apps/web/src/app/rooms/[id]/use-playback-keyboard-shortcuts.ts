'use client';

import { useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react';

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || Boolean(target.closest('input, textarea, select, button, [data-piano-keyboard], [role="textbox"], [contenteditable="true"]'));
}

function isVideoTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLVideoElement;
}

function isControlledKey(key: string): boolean {
  return ['k', ' ', 'f', 'm', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key.toLowerCase());
}

export function usePlaybackKeyboardShortcuts({
  canControlPlayback,
  busy,
  hasPlayback,
  canToggleFullscreen,
  currentTime,
  duration,
  volume,
  onTogglePlayback,
  onSeek,
  onToggleFullscreen,
}: {
  canControlPlayback: boolean;
  busy: boolean;
  hasPlayback: boolean;
  canToggleFullscreen: boolean;
  currentTime: number;
  duration: number;
  volume: { level: number; change(level: number): void; toggleMute(): void } | null;
  onTogglePlayback(): void;
  onSeek(time: number): void;
  onToggleFullscreen(): void | Promise<void>;
}) {
  return useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isInteractiveTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (volume && (key === 'arrowup' || key === 'arrowdown')) {
      event.preventDefault();
      const step = key === 'arrowup' ? 0.1 : -0.1;
      volume.change(Math.max(0, Math.min(1, Math.round((volume.level + step) * 100) / 100)));
      return;
    }
    if (event.repeat) {
      if (isVideoTarget(event.target) && isControlledKey(event.key)) event.preventDefault();
      return;
    }
    if (key === 'm' && volume) {
      event.preventDefault();
      volume.toggleMute();
      return;
    }

    if (key === 'f' && canToggleFullscreen) {
      event.preventDefault();
      void onToggleFullscreen();
      return;
    }
    if (key === 'k' || event.key === ' ') {
      if (!hasPlayback) return;
      if (!canControlPlayback || busy) {
        if (isVideoTarget(event.target)) event.preventDefault();
        return;
      }
      event.preventDefault();
      onTogglePlayback();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!canControlPlayback || busy || !hasPlayback) {
      if (isVideoTarget(event.target)) event.preventDefault();
      return;
    }
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -5 : 5;
    const nextTime = Math.max(0, currentTime + step);
    onSeek(duration > 0 ? Math.min(duration, nextTime) : nextTime);
  }, [busy, canControlPlayback, canToggleFullscreen, currentTime, duration, hasPlayback, onSeek, onToggleFullscreen, onTogglePlayback, volume]);
}
