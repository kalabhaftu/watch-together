import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';

export const ROOM_CAMERA_AUTO_DISABLE_DELAY_MS = 15_000;

export function isVeryPoorCameraConnection(estimate: NetworkQualitySnapshot): boolean {
  if (estimate.state !== 'available') return false;
  if (!estimate.online) return true;

  const effectiveType = estimate.effectiveType?.toLowerCase();
  return effectiveType === 'slow-2g'
    || effectiveType === '2g'
    || (estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.15)
    || (estimate.rttMs !== null && estimate.rttMs >= 2_000);
}
