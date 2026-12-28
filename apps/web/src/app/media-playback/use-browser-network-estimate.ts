'use client';

import { useEffect, useState } from 'react';
import type { NetworkQualitySnapshot } from '../../../../../packages/contracts/network-quality';
import { subscribeToNetworkEstimate } from './network-estimate-store';

export type { NetworkQualitySnapshot } from '../../../../../packages/contracts/network-quality';

export function useBrowserNetworkEstimate(enabled = true): NetworkQualitySnapshot {
  const [snapshot, setSnapshot] = useState<NetworkQualitySnapshot>({ state: 'checking' });

  useEffect(() => {
    if (!enabled) return;
    return subscribeToNetworkEstimate(setSnapshot);
  }, [enabled]);

  return snapshot;
}
