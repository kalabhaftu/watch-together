'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type RoomCameraOperationRunner = <T>(operation: () => Promise<T>) => Promise<T>;

export function useRoomCameraOperations() {
  const [pendingCount, setPendingCount] = useState(0);
  const pendingQueueRef = useRef<Promise<void>>(Promise.resolve());
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback<RoomCameraOperationRunner>((operation) => {
    if (mountedRef.current) setPendingCount((count) => count + 1);
    const current = pendingQueueRef.current.catch(() => undefined).then(operation);
    pendingQueueRef.current = current.then(() => undefined, () => undefined);
    const finish = () => {
      if (mountedRef.current) setPendingCount((count) => Math.max(0, count - 1));
    };
    void current.then(finish, finish);
    return current;
  }, []);

  return { run, busy: pendingCount > 0 };
}
