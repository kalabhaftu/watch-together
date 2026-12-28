'use client';

import { useCallback, useEffect, useState } from 'react';
import { loadMediaProcessing } from './media-library-client';

type ShareProcessingState = 'checking' | 'processing' | 'ready' | 'unavailable';
const ACTIVE_STATES = new Set(['waiting_capacity', 'queued', 'probing', 'cancel_requested']);
const CHECK_CONCURRENCY = 6;

/** Check only non-native assets, with bounded requests and polling for active jobs. */
export function useRoomShareProcessing(assetIds: string[]) {
  const key = [...new Set(assetIds)].sort().join(',');
  const [states, setStates] = useState<Record<string, ShareProcessingState>>({});
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ids = key ? key.split(',') : [];
    setStates(Object.fromEntries(ids.map((id) => [id, 'checking' as const])));

    async function check(pending: string[]): Promise<void> {
      let index = 0;
      const active: string[] = [];
      async function worker(): Promise<void> {
        while (!controller.signal.aborted && index < pending.length) {
          const id = pending[index++]!;
          let state: ShareProcessingState = 'unavailable';
          try {
            const result = await loadMediaProcessing(id, controller.signal);
            if (result.job.state === 'ready' && result.renditions.length > 0) state = 'ready';
            else if (ACTIVE_STATES.has(result.job.state)) {
              state = 'processing';
              active.push(id);
            }
          } catch {
            // A failed status check cannot authorize a share. Refresh can retry it.
          }
          if (!controller.signal.aborted) setStates((current) => ({ ...current, [id]: state }));
        }
      }
      await Promise.all(Array.from({ length: Math.min(CHECK_CONCURRENCY, pending.length) }, () => worker()));
      if (!controller.signal.aborted && active.length) timer = setTimeout(() => void check(active), 5_000);
    }

    void check(ids);
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [key, revision]);

  return { states, refresh };
}
