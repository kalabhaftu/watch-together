'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import {
  LOCAL_FILE_PLAYBACK_CLEARED_EVENT,
  clearStoredLocalFiles,
  deleteStoredLocalFile,
  readAllStoredLocalFiles,
  writeStoredLocalFile,
  type SelectedLocalPlaybackFile,
} from './local-file-playback-storage';

export type { SelectedLocalPlaybackFile } from './local-file-playback-storage';

type LocalFilePlaybackSession = {
  read(roomId: string): SelectedLocalPlaybackFile | null;
  write(roomId: string, selection: SelectedLocalPlaybackFile): void;
  clear(roomId: string): void;
  subscribe(listener: () => void): () => void;
};

const EMPTY_SESSION: LocalFilePlaybackSession = {
  read: () => null,
  write: () => {},
  clear: () => {},
  subscribe: () => () => {},
};

const LocalFilePlaybackSessionContext = createContext(EMPTY_SESSION);
const PUBLIC_PATHS = new Set(['/', '/login', '/register']);

export function LocalFilePlaybackSessionProvider({ children }: { children: ReactNode }) {
  const filesRef = useRef(new Map<string, SelectedLocalPlaybackFile>());
  const touchedRef = useRef(new Set<string>());
  const hydrationEpochRef = useRef(0);
  const listenersRef = useRef(new Set<() => void>());
  const pathname = usePathname();

  const emit = useCallback(() => {
    for (const listener of [...listenersRef.current]) listener();
  }, []);

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const read = useCallback((roomId: string) => filesRef.current.get(roomId) ?? null, []);

  const write = useCallback((roomId: string, selection: SelectedLocalPlaybackFile) => {
    touchedRef.current.add(roomId);
    filesRef.current.set(roomId, selection);
    emit();
    void writeStoredLocalFile(roomId, selection).catch(() => {
      // The in-memory selection still works for this tab when IndexedDB is unavailable.
    });
  }, [emit]);

  const clear = useCallback((roomId: string) => {
    touchedRef.current.add(roomId);
    const hadSelection = filesRef.current.delete(roomId);
    if (hadSelection) emit();
    void deleteStoredLocalFile(roomId).catch(() => {
      // A failed delete leaves an old file for the next hydration; the tab stays cleared.
    });
  }, [emit]);

  const clearAll = useCallback((forgetTouched: boolean) => {
    hydrationEpochRef.current += 1;
    if (forgetTouched) touchedRef.current.clear();
    const hadSelections = filesRef.current.size > 0;
    filesRef.current.clear();
    if (hadSelections) emit();
    void clearStoredLocalFiles().catch(() => {
      // Storage may be unavailable; nothing else to clear in that case.
    });
  }, [emit]);

  // Restore previously selected files for this browser so a refresh keeps local playback ready.
  useEffect(() => {
    let cancelled = false;
    const epoch = hydrationEpochRef.current;
    void readAllStoredLocalFiles()
      .then((stored) => {
        if (cancelled || epoch !== hydrationEpochRef.current) return;
        let restored = false;
        for (const entry of stored) {
          if (touchedRef.current.has(entry.roomId)) continue;
          if (filesRef.current.has(entry.roomId)) continue;
          filesRef.current.set(entry.roomId, entry.selection);
          restored = true;
        }
        if (restored) emit();
      })
      .catch(() => {
        // IndexedDB is optional; selections still live in memory for the current tab.
      });
    return () => {
      cancelled = true;
    };
  }, [emit]);

  // Sign-out and account deletion ask every tab to drop local playback state.
  useEffect(() => {
    const onCleared = () => {
      hydrationEpochRef.current += 1;
      touchedRef.current.clear();
      const hadSelections = filesRef.current.size > 0;
      filesRef.current.clear();
      if (hadSelections) emit();
    };
    window.addEventListener(LOCAL_FILE_PLAYBACK_CLEARED_EVENT, onCleared);
    return () => window.removeEventListener(LOCAL_FILE_PLAYBACK_CLEARED_EVENT, onCleared);
  }, [emit]);

  // Public entry pages intentionally forget any prior room selection.
  useEffect(() => {
    if (PUBLIC_PATHS.has(pathname)) clearAll(true);
  }, [clearAll, pathname]);

  const value = useMemo(
    () => ({ read, write, clear, subscribe }),
    [clear, read, subscribe, write],
  );

  return (
    <LocalFilePlaybackSessionContext.Provider value={value}>
      {children}
    </LocalFilePlaybackSessionContext.Provider>
  );
}

export function useLocalFilePlaybackSession() {
  return useContext(LocalFilePlaybackSessionContext);
}
