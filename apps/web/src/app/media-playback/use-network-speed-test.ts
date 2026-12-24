'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const SPEED_TEST_URL = '/api/speed-test';
const SPEED_TEST_TIMEOUT_MS = 20_000;

export type NetworkSpeedTestState =
  | { state: 'idle' }
  | { state: 'testing' }
  | { state: 'done'; mbps: number; bytes: number; durationMs: number }
  | { state: 'error'; message: string };

export function useNetworkSpeedTest() {
  const [state, setState] = useState<NetworkSpeedTestState>({ state: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const cancel = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.abort();
    controllerRef.current = null;
    setState({ state: 'idle' });
  }, []);

  const measure = useCallback(async () => {
    if (controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, SPEED_TEST_TIMEOUT_MS);
    setState({ state: 'testing' });
    const startedAt = performance.now();
    try {
      const response = await fetch(SPEED_TEST_URL, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Speed test unavailable.');
      const body = await response.arrayBuffer();
      if (controller.signal.aborted) return;
      const durationMs = Math.max(1, performance.now() - startedAt);
      if (body.byteLength < 1) throw new Error('Speed test returned no data.');
      const mbps = (body.byteLength * 8) / (durationMs / 1_000) / 1_000_000;
      setState({ state: 'done', mbps, bytes: body.byteLength, durationMs });
    } catch {
      if (timedOut) setState({ state: 'error', message: 'The speed test timed out. Try again.' });
      else if (!controller.signal.aborted) {
        setState({ state: 'error', message: 'Could not measure download speed. Check your connection and try again.' });
      }
    } finally {
      window.clearTimeout(timeout);
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, []);

  return { state, measure, cancel };
}
