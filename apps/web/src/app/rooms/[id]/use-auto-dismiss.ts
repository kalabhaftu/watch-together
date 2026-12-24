'use client';

import { useEffect, useRef } from 'react';

/** Clear a transient status, warning or error message after it has had time to be read. */
export function useAutoDismiss(value: unknown, clear: () => void, delayMs = 8_000): void {
  const clearRef = useRef(clear);
  clearRef.current = clear;
  const active = Boolean(value);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => clearRef.current(), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs, value]);
}
