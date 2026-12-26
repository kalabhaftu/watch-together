'use client';

import { useEffect, useSyncExternalStore } from 'react';
import {
  AuthRequestError,
  authRequest,
  readAccountSettings,
  type YouTubeControlsMode,
} from '../auth-client';

const CONTROLS_MODE_EVENT = 'watch:youtube-controls-mode-changed';
const PREFERENCE_READY_TIMEOUT_MS = 1_500;

export type YouTubeControlsPreference = {
  mode: YouTubeControlsMode;
  ready: boolean;
};

let snapshot: YouTubeControlsPreference = { mode: 'watch', ready: false };
let preferenceLoaded = false;
let pending: Promise<void> | null = null;
let readyTimer: number | undefined;
const listeners = new Set<() => void>();

function updateSnapshot(mode: YouTubeControlsMode, ready: boolean, notifyWindow: boolean): void {
  const changed = snapshot.mode !== mode || snapshot.ready !== ready;
  snapshot = { mode, ready };
  if (ready) preferenceLoaded = true;
  if (changed) {
    for (const listener of [...listeners]) listener();
  }
  if (notifyWindow && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<YouTubeControlsMode>(CONTROLS_MODE_EVENT, { detail: mode }));
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readSnapshot(): YouTubeControlsPreference {
  return snapshot;
}

const SERVER_SNAPSHOT: YouTubeControlsPreference = { mode: 'watch', ready: false };

function readServerSnapshot(): YouTubeControlsPreference {
  return SERVER_SNAPSHOT;
}

function clearReadyTimer(): void {
  if (readyTimer === undefined) return;
  window.clearTimeout(readyTimer);
  readyTimer = undefined;
}

function loadPreference(): Promise<void> {
  if (preferenceLoaded) return Promise.resolve();
  if (pending) return pending;
  if (typeof window !== 'undefined' && readyTimer === undefined && !snapshot.ready) {
    readyTimer = window.setTimeout(() => {
      readyTimer = undefined;
      if (!snapshot.ready) updateSnapshot(snapshot.mode, true, false);
    }, PREFERENCE_READY_TIMEOUT_MS);
  }
  pending = authRequest('settings', 'GET')
    .then((result) => {
      const settings = readAccountSettings(result);
      if (settings) updateSnapshot(settings.youtubeControlsMode, true, false);
      else updateSnapshot(snapshot.mode, true, false);
    })
    .catch((error: unknown) => {
      if (error instanceof AuthRequestError && error.status === 401) {
        preferenceLoaded = true;
        updateSnapshot('watch', true, false);
      } else {
        updateSnapshot(snapshot.mode, true, false);
      }
    })
    .finally(() => {
      pending = null;
      clearReadyTimer();
    });
  return pending;
}

/** Reads the signed-in account's YouTube controls preference and keeps it in sync across players. */
export function useYouTubeControlsPreference(): YouTubeControlsPreference {
  const state = useSyncExternalStore(subscribe, readSnapshot, readServerSnapshot);

  useEffect(() => {
    void loadPreference();
    const onModeEvent = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (detail === 'watch' || detail === 'native' || detail === 'youtube') updateSnapshot(detail, true, false);
    };
    const onViewerChange = () => {
      preferenceLoaded = false;
      pending = null;
      void loadPreference();
    };
    window.addEventListener(CONTROLS_MODE_EVENT, onModeEvent);
    window.addEventListener('watch:viewer-change', onViewerChange);
    return () => {
      window.removeEventListener(CONTROLS_MODE_EVENT, onModeEvent);
      window.removeEventListener('watch:viewer-change', onViewerChange);
    };
  }, []);

  return state;
}

export async function saveYouTubeControlsPreference(next: YouTubeControlsMode): Promise<YouTubeControlsMode> {
  const result = await authRequest('settings', 'PATCH', { youtubeControlsMode: next });
  const settings = readAccountSettings(result);
  if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
  clearReadyTimer();
  pending = null;
  preferenceLoaded = true;
  updateSnapshot(settings.youtubeControlsMode, true, true);
  return settings.youtubeControlsMode;
}
