'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { DirectCallController } from './controller';

/** Mount once for the signed-in user so incoming calls can be discovered across pages. */
export function useDirectCalls(userId: string | null) {
  const controller = useMemo(() => new DirectCallController(userId ?? ''), [userId]);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  useEffect(() => {
    if (!userId) return;
    controller.startPolling();
    return () => controller.dispose();
  }, [controller, userId]);

  return { ...snapshot, controller: userId ? controller : null };
}
