import { useCallback, useEffect, useRef, useState } from 'react';
import { startDesktopSharedBrowser, type DesktopSharedBrowserStartSelection } from './desktop-shared-browser-client';

type Attempt = { roomId: string; id: string; selection: DesktopSharedBrowserStartSelection };

export function useDesktopSharedBrowserStartRequest(roomId: string) {
  const pending = useRef<Attempt | null>(null);
  const [locked, setLocked] = useState(false);
  const clear = useCallback(() => {
    pending.current = null;
    setLocked(false);
  }, []);
  useEffect(() => clear(), [roomId, clear]);

  const start = useCallback(async (selection: DesktopSharedBrowserStartSelection) => {
    if (!pending.current || pending.current.roomId !== roomId) {
      pending.current = { roomId, id: crypto.randomUUID(), selection: { ...selection } };
    }
    const attempt = pending.current;
    setLocked(true);
    try {
      const session = await startDesktopSharedBrowser(roomId, attempt.id, attempt.selection);
      if (pending.current === attempt) clear();
      return session;
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
      if (typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429 &&
        pending.current === attempt) clear();
      throw error;
    }
  }, [roomId, clear]);
  return { start, clear, locked };
}
