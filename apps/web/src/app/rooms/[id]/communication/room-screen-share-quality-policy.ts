import {
  getBrowser,
  ScreenSharePresets,
  type ScreenShareCaptureOptions,
  type VideoEncoding,
} from 'livekit-client';
import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';
import type { DataSaverMode } from '../../../auth-client';

export type RoomScreenShareQualityMode = 'automatic' | 'extreme-data-saver' | 'data-saver' | 'standard' | 'high';
type ScreenShareTargetKey = Exclude<RoomScreenShareQualityMode, 'automatic'>;

export type RoomScreenShareQualityProfile = {
  mode: RoomScreenShareQualityMode;
  label: string;
  targetLabel: string;
  maxHeight: number;
  maxFrameRate: number;
  maxBitrate: number;
  resolution: NonNullable<ScreenShareCaptureOptions['resolution']>;
  screenShareEncoding: VideoEncoding;
};

type ScreenSharePreset = (typeof ScreenSharePresets)[keyof typeof ScreenSharePresets];

const targets = {
  'extreme-data-saver': {
    label: 'Extreme Data Saver',
    preset: ScreenSharePresets.h360fps3,
  },
  'data-saver': {
    label: 'Data Saver',
    preset: ScreenSharePresets.h360fps15,
  },
  standard: {
    label: 'Standard',
    preset: ScreenSharePresets.h720fps15,
  },
  high: {
    label: 'High',
    preset: ScreenSharePresets.h1080fps30,
  },
} satisfies Record<ScreenShareTargetKey, { label: string; preset: ScreenSharePreset }>;

const modeOptions = [
  { value: 'automatic', label: 'Automatic' },
  { value: 'extreme-data-saver', label: 'Extreme Data Saver' },
  { value: 'data-saver', label: 'Data Saver' },
  { value: 'standard', label: 'Standard' },
  { value: 'high', label: 'High' },
] as const satisfies ReadonlyArray<{ value: RoomScreenShareQualityMode; label: string }>;

function automaticTarget(estimate: NetworkQualitySnapshot): ScreenShareTargetKey {
  if (estimate.state === 'checking') return 'data-saver';
  if (!estimate.online) return 'extreme-data-saver';
  if (estimate.state === 'unsupported') return 'standard';

  const effectiveType = estimate.effectiveType?.toLowerCase();
  const verySlowDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.5;
  if (effectiveType === 'slow-2g' || effectiveType === '2g' || verySlowDownlink) {
    return 'extreme-data-saver';
  }

  const limitedDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps < 1.5;
  if (estimate.saveData || effectiveType === '3g' || limitedDownlink) return 'data-saver';
  return 'standard';
}

export function roomScreenShareQualityModes() {
  return modeOptions;
}

export function roomScreenShareQualityModeForAccount(mode: DataSaverMode): RoomScreenShareQualityMode {
  if (mode === 'high') return 'high';
  if (mode === 'balanced') return 'standard';
  if (mode === 'data-saver') return 'data-saver';
  if (mode === 'extreme') return 'extreme-data-saver';
  return 'automatic';
}

export function roomScreenShareQualityProfile(
  mode: RoomScreenShareQualityMode,
  estimate: NetworkQualitySnapshot,
): RoomScreenShareQualityProfile {
  const targetKey = mode === 'automatic' ? automaticTarget(estimate) : mode;
  const target = targets[targetKey];
  const resolution = target.preset.resolution;
  const frameRate = resolution.frameRate ?? target.preset.encoding.maxFramerate ?? 15;
  const label = mode === 'automatic' ? `Automatic · ${target.label}` : target.label;

  return {
    mode,
    label,
    targetLabel: `up to ${resolution.height}p at ${frameRate} fps`,
    maxHeight: resolution.height,
    maxFrameRate: frameRate,
    maxBitrate: target.preset.encoding.maxBitrate,
    resolution,
    screenShareEncoding: {
      maxBitrate: target.preset.encoding.maxBitrate,
      maxFramerate: frameRate,
      priority: target.preset.encoding.priority,
    },
  };
}

export function usesSafari17ScreenCaptureFallback() {
  const browser = getBrowser();
  if (!browser) return false;
  if (browser.name === 'Safari' && browser.version.startsWith('17.')) return true;
  const iosMajorVersion = Number.parseInt(browser.osVersion?.split('.')[0] ?? '', 10);
  return browser.os === 'iOS' && Number.isFinite(iosMajorVersion) && iosMajorVersion >= 17;
}

export function roomScreenShareCaptureOptions(
  includeAudio: boolean,
  profile: RoomScreenShareQualityProfile,
): ScreenShareCaptureOptions {
  return {
    audio: includeAudio,
    systemAudio: includeAudio ? 'include' : 'exclude',
    contentHint: 'detail',
    ...(!usesSafari17ScreenCaptureFallback() ? { resolution: profile.resolution } : {}),
  };
}
