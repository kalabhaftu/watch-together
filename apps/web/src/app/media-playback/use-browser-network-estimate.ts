'use client';

import { useEffect, useState } from 'react';
import type { NetworkQualitySnapshot } from '../../../../../packages/contracts/network-quality';

export type { NetworkQualitySnapshot } from '../../../../../packages/contracts/network-quality';

type NetworkInformation = EventTarget & {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
};

function browserConnection(): NetworkInformation | null {
  const browserNavigator = navigator as Navigator & { connection?: NetworkInformation };
  return browserNavigator.connection ?? null;
}

function readPositiveNumber(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function readSnapshot(connection: NetworkInformation | null): NetworkQualitySnapshot {
  if (!connection) return { state: 'unsupported', online: navigator.onLine };
  return {
    state: 'available',
    online: navigator.onLine,
    effectiveType: connection.effectiveType ?? null,
    downlinkMbps: readPositiveNumber(connection.downlink),
    rttMs: readPositiveNumber(connection.rtt),
    saveData: connection.saveData === true,
    estimateSource: 'browser',
  };
}

async function readAppRoundTripSnapshot(): Promise<NetworkQualitySnapshot> {
  const startedAt = performance.now();
  try {
    const response = await fetch('/api/ping', {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(2_000),
    });
    if (!response.ok) throw new Error('Status endpoint unavailable.');
    const elapsedMs = Math.max(1, performance.now() - startedAt);
    return {
      state: 'available',
      online: navigator.onLine,
      effectiveType: null,
      downlinkMbps: null,
      rttMs: elapsedMs,
      saveData: false,
      estimateSource: 'app-round-trip',
    };
  } catch {
    return { state: 'unsupported', online: navigator.onLine };
  }
}

export function useBrowserNetworkEstimate(enabled = true): NetworkQualitySnapshot {
  const [snapshot, setSnapshot] = useState<NetworkQualitySnapshot>({ state: 'checking' });

  useEffect(() => {
    if (!enabled) return;
    const connection = browserConnection();
    let disposed = false;
    const refresh = () => {
      if (connection) {
        setSnapshot(readSnapshot(connection));
        return;
      }
      void readAppRoundTripSnapshot().then((next) => {
        if (!disposed) setSnapshot(next);
      });
    };
    refresh();
    const timer = connection ? null : window.setInterval(refresh, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    connection?.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      if (timer !== null) window.clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      connection?.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled]);

  return snapshot;
}
