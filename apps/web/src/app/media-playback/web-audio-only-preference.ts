'use client';

import { useSyncExternalStore } from 'react';

const KEY = 'watch:audio-only-default';
const CHANGE_EVENT = 'watch:audio-only-default-changed';

function readPreference(): boolean {
  try { return window.localStorage.getItem(KEY) === 'true'; }
  catch { return false; }
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('storage', listener);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

export function useWebAudioOnlyPreference(): boolean {
  return useSyncExternalStore(subscribe, readPreference, () => false);
}

export function saveWebAudioOnlyPreference(enabled: boolean): boolean {
  try {
    window.localStorage.setItem(KEY, String(enabled));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}
