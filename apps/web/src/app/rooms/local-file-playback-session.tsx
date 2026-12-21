'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { PlaybackSource } from '../playback-contracts';

export type SelectedLocalPlaybackFile = { file: File; source: PlaybackSource };

type LocalFilePlaybackSession = {
  read(roomId: string): SelectedLocalPlaybackFile | null;
  write(roomId: string, selection: SelectedLocalPlaybackFile): void;
  clear(roomId: string): void;
};

const EMPTY_SESSION: LocalFilePlaybackSession = {
  read: () => null,
  write: () => {},
  clear: () => {},
};

const LocalFilePlaybackSessionContext = createContext(EMPTY_SESSION);

export function LocalFilePlaybackSessionProvider({ children }: { children: ReactNode }) {
  const filesRef = useRef(new Map<string, SelectedLocalPlaybackFile>());
  const pathname = usePathname();
  const read = useCallback((roomId: string) => filesRef.current.get(roomId) ?? null, []);
  const write = useCallback((roomId: string, selection: SelectedLocalPlaybackFile) => {
    filesRef.current.set(roomId, selection);
  }, []);
  const clear = useCallback((roomId: string) => {
    filesRef.current.delete(roomId);
  }, []);
  const value = useMemo(() => ({ read, write, clear }), [clear, read, write]);

  useEffect(() => {
    if (pathname === '/' || pathname === '/login' || pathname === '/register') filesRef.current.clear();
  }, [pathname]);

  return (
    <LocalFilePlaybackSessionContext.Provider value={value}>
      {children}
    </LocalFilePlaybackSessionContext.Provider>
  );
}

export function useLocalFilePlaybackSession() {
  return useContext(LocalFilePlaybackSessionContext);
}
