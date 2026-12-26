'use client';

import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'watch:low-memory-mode';
const CHANGE_EVENT = 'watch:device-performance-change';
let fallbackMode = false;
let memoryOnly = false;

function readMode(): boolean {
  if (memoryOnly) return fallbackMode;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return fallbackMode;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      memoryOnly = false;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

export function setDeviceLowMemoryMode(enabled: boolean) {
  fallbackMode = enabled;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    memoryOnly = false;
  } catch {
    memoryOnly = true;
    // Keep the preference for this page when storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useDeviceLowMemoryMode() {
  // Suppress optional artwork during server rendering until the device preference is known.
  return useSyncExternalStore(subscribe, readMode, () => true);
}
