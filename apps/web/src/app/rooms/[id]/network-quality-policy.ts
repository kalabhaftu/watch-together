import type { NetworkQualitySnapshot } from './use-browser-network-estimate';

export type AdaptiveNetworkQualityCap = {
  maxHeight: 240 | 480;
  reason: 'slow-network' | 'limited-network' | 'browser-data-saver';
};

export function readAdaptiveNetworkQualityCap(
  estimate: NetworkQualitySnapshot,
): AdaptiveNetworkQualityCap | null {
  if (estimate.state !== 'available' || !estimate.online) return null;

  const effectiveType = estimate.effectiveType?.toLowerCase();
  const verySlowDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.5;
  if (effectiveType === 'slow-2g' || effectiveType === '2g' || verySlowDownlink) {
    return { maxHeight: 240, reason: 'slow-network' };
  }
  if (estimate.saveData) return { maxHeight: 480, reason: 'browser-data-saver' };

  const limitedDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps < 1.5;
  if (effectiveType === '3g' || limitedDownlink) {
    return { maxHeight: 480, reason: 'limited-network' };
  }
  return null;
}
