'use client';

import { useCallback, useRef } from 'react';
import type { SharedBrowserScreenPreset } from '../../../../../../packages/contracts/shared-browser';
import { createClientUuid } from '../../create-client-uuid';
import { SharedBrowserRequestError, startSharedBrowserSession } from './shared-browser-client';

type StartAttempt = {
  roomId: string;
  screen: SharedBrowserScreenPreset | undefined;
  durationSeconds: number | undefined;
  cloudProfileId: string | undefined;
  id: string;
};

/** Keep an uncertain start identifiable when the owner retries after a lost response. */
export function useSharedBrowserStartRequest(roomId: string) {
  const pending = useRef<StartAttempt | null>(null);

  const clear = useCallback(() => { pending.current = null; }, []);
  const start = useCallback(async (
    screen: SharedBrowserScreenPreset | undefined,
    durationSeconds?: number,
    cloudProfileId?: string,
  ) => {
    if (!pending.current || pending.current.roomId !== roomId || pending.current.screen !== screen ||
      pending.current.durationSeconds !== durationSeconds || pending.current.cloudProfileId !== cloudProfileId) {
      pending.current = { roomId, screen, durationSeconds, cloudProfileId, id: createClientUuid() };
    }
    const attempt = pending.current;
    try {
      const session = await startSharedBrowserSession(roomId, screen, attempt.id, durationSeconds, cloudProfileId);
      if (pending.current === attempt) pending.current = null;
      return session;
    } catch (error) {
      // Preserve the ID for timeouts, rate limits and server failures. An earlier
      // attempt may already have committed its reservation.
      if (error instanceof SharedBrowserRequestError && error.status >= 400 && error.status < 500 &&
        error.status !== 408 && error.status !== 429 && pending.current === attempt) pending.current = null;
      throw error;
    }
  }, [roomId]);

  return { start, clear };
}
