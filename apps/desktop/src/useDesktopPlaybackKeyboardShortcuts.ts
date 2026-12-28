import { useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react';

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || Boolean(
    target.closest('input, textarea, select, button, [data-piano-keyboard], [role="textbox"], [contenteditable="true"]'),
  );
}

function isVideoTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLVideoElement;
}

function isControlledKey(key: string): boolean {
  return ['k', ' ', 'f', 'arrowleft', 'arrowright'].includes(key.toLowerCase());
}

export function useDesktopPlaybackKeyboardShortcuts({
  isOwner,
  busy,
  hasPlayback,
  canToggleFullscreen,
  currentTime,
  duration,
  onTogglePlayback,
  onSeek,
  onToggleFullscreen,
}: {
  isOwner: boolean;
  busy: boolean;
  hasPlayback: boolean;
  canToggleFullscreen: boolean;
  currentTime: number;
  duration: number;
  onTogglePlayback(): void;
  onSeek(time: number): void;
  onToggleFullscreen(): void | Promise<void>;
}) {
  return useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || isInteractiveTarget(event.target)) return;
    if (event.repeat) {
      if (isVideoTarget(event.target) && isControlledKey(event.key)) event.preventDefault();
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 'f' && canToggleFullscreen) {
      event.preventDefault();
      void onToggleFullscreen();
      return;
    }

    if (key === 'k' || event.key === ' ') {
      if (!hasPlayback) return;
      if (!isOwner || busy) {
        if (isVideoTarget(event.target)) event.preventDefault();
        return;
      }
      event.preventDefault();
      onTogglePlayback();
      return;
    }

    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!isOwner || busy || !hasPlayback) {
      if (isVideoTarget(event.target)) event.preventDefault();
      return;
    }

    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -5 : 5;
    const nextTime = Math.max(0, currentTime + step);
    onSeek(duration > 0 ? Math.min(duration, nextTime) : nextTime);
  }, [
    busy,
    canToggleFullscreen,
    currentTime,
    duration,
    hasPlayback,
    isOwner,
    onSeek,
    onToggleFullscreen,
    onTogglePlayback,
  ]);
}
