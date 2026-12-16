import { VideoPresets } from 'livekit-client';
import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';
import type { DataSaverMode } from '../../../auth-client';

export type RoomCameraQualityMode = 'automatic' | 'data-saver' | 'standard' | 'high';

export type RoomCameraQualityProfile = {
  key: '180p' | '360p' | '540p' | '720p';
  label: string;
  maxHeight: number;
  resolution: (typeof VideoPresets)[keyof typeof VideoPresets]['resolution'];
};

export function roomCameraQualityModeForAccount(mode: DataSaverMode): RoomCameraQualityMode {
  if (mode === 'high') return 'high';
  if (mode === 'balanced') return 'standard';
  if (mode === 'data-saver' || mode === 'extreme') return 'data-saver';
  return 'automatic';
}

const profiles = {
  '180p': { key: '180p', label: '180p', maxHeight: 180, resolution: VideoPresets.h180.resolution },
  '360p': { key: '360p', label: '360p', maxHeight: 360, resolution: VideoPresets.h360.resolution },
  '540p': { key: '540p', label: '540p', maxHeight: 540, resolution: VideoPresets.h540.resolution },
  '720p': { key: '720p', label: '720p', maxHeight: 720, resolution: VideoPresets.h720.resolution },
} satisfies Record<RoomCameraQualityProfile['key'], RoomCameraQualityProfile>;

export function roomCameraQualityProfile(
  mode: RoomCameraQualityMode,
  estimate: NetworkQualitySnapshot,
): RoomCameraQualityProfile {
  if (mode === 'data-saver') return profiles['180p'];
  if (mode === 'standard') return profiles['540p'];
  if (mode === 'high') return profiles['720p'];

  if (estimate.state === 'checking') return profiles['360p'];
  if (estimate.state === 'unsupported') return profiles['540p'];
  if (!estimate.online) return profiles['180p'];

  const effectiveType = estimate.effectiveType?.toLowerCase();
  const verySlowDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.5;
  if (effectiveType === 'slow-2g' || effectiveType === '2g' || verySlowDownlink) {
    return profiles['180p'];
  }

  const limitedDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps < 1.5;
  if (estimate.saveData || effectiveType === '3g' || limitedDownlink) {
    return profiles['360p'];
  }
  return profiles['540p'];
}

export function roomCameraQualityModes() {
  return [
    { value: 'automatic', label: 'Automatic' },
    { value: 'data-saver', label: 'Data saver · up to 180p' },
    { value: 'standard', label: 'Standard · up to 540p' },
    { value: 'high', label: 'High · up to 720p' },
  ] as const;
}
