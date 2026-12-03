'use client';

import { useEffect, useState } from 'react';
import type { NetworkQualitySnapshot } from '../../../../../../packages/contracts/network-quality';

export type { NetworkQualitySnapshot } from '../../../../../../packages/contracts/network-quality';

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
  };
}

export function useBrowserNetworkEstimate(): NetworkQualitySnapshot {
  const [snapshot, setSnapshot] = useState<NetworkQualitySnapshot>({ state: 'checking' });

  useEffect(() => {
    const connection = browserConnection();
    const refresh = () => setSnapshot(readSnapshot(connection));
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    connection?.addEventListener('change', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      connection?.removeEventListener('change', refresh);
    };
  }, []);

  return snapshot;
}
