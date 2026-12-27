'use client';

import { useCallback, useEffect, useState } from 'react';
import { playRoomChatTone, unlockRoomChatAudio } from '../../../../../packages/browser-audio/room-chat-tone';

const KEY = 'watch.room-chat-sound.v1';
const CHANGE = 'watch:notification-sound-change';
let context: AudioContext | null = null;
let lastPlayed = 0;

export function playNotificationSound() {
  if (typeof window === 'undefined') return;
  try {
    if (localStorage.getItem(KEY) === 'false' || Date.now() - lastPlayed < 800) return;
  } catch { return; }
  if (context?.state !== 'running') return;
  lastPlayed = Date.now();
  playRoomChatTone(context);
}

export function useNotificationAudio() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    const sync = () => {
      try { setEnabled(localStorage.getItem(KEY) !== 'false'); } catch { setEnabled(false); }
    };
    sync();
    window.addEventListener(CHANGE, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(CHANGE, sync); window.removeEventListener('storage', sync); };
  }, []);
  const changeEnabled = useCallback((value: boolean) => {
    setEnabled(value);
    if (value) context = unlockRoomChatAudio(context);
    try { localStorage.setItem(KEY, String(value)); } catch { /* Storage may be unavailable. */ }
    window.dispatchEvent(new Event(CHANGE));
  }, []);
  return { enabled, changeEnabled };
}

export function useUnlockNotificationAudio() {
  useEffect(() => {
    const unlock = () => { context = unlockRoomChatAudio(context); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);
}
