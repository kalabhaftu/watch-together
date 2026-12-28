import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { AuthRequestError } from './auth-client';

export function isTransientIdentityError(error: unknown): boolean {
  return error instanceof AuthRequestError &&
    (error.status === 0 || error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500);
}

/** Retry account verification independently of the persisted message retry schedule. */
export function useOutboxIdentityRetry(scope: string | null, retry: RefObject<() => void>) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);
  const mounted = useRef(true);
  const reset = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    attempts.current = 0;
  }, []);
  const schedule = useCallback(() => {
    if (!mounted.current || timer.current !== null || !navigator.onLine || document.visibilityState === 'hidden') return;
    const delay = Math.min(30_000, 2_000 * 2 ** Math.min(attempts.current++, 4));
    timer.current = setTimeout(() => {
      timer.current = null;
      if (navigator.onLine && document.visibilityState !== 'hidden') retry.current();
    }, delay);
  }, [retry]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      reset();
    };
  }, [scope, reset]);
  return { schedule, reset };
}
