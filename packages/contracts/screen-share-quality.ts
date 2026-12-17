import type { DataSaverMode } from './account-settings';
import type { NetworkQualitySnapshot } from './network-quality';

export type ScreenShareQualityMode =
  | 'automatic'
  | 'extreme-data-saver'
  | 'data-saver'
  | 'standard'
  | 'high';

type ScreenShareTargetMode = Exclude<ScreenShareQualityMode, 'automatic'>;

export type ScreenShareQualityProfile = {
  mode: ScreenShareQualityMode;
  label: string;
  targetLabel: string;
  maxHeight: number;
  maxFrameRate: number;
  maxBitrate: number;
  width: number;
  height: number;
};

const targets = {
  'extreme-data-saver': {
    label: 'Extreme Data Saver',
    width: 640,
    height: 360,
    maxFrameRate: 3,
    maxBitrate: 200_000,
  },
  'data-saver': {
    label: 'Data Saver',
    width: 640,
    height: 360,
    maxFrameRate: 15,
    maxBitrate: 400_000,
  },
  standard: {
    label: 'Standard',
    width: 1280,
    height: 720,
    maxFrameRate: 15,
    maxBitrate: 1_500_000,
  },
  high: {
    label: 'High',
    width: 1920,
    height: 1080,
    maxFrameRate: 30,
    maxBitrate: 5_000_000,
  },
} satisfies Record<ScreenShareTargetMode, {
  label: string;
  width: number;
  height: number;
  maxFrameRate: number;
  maxBitrate: number;
}>;

const modeOptions = [
  { value: 'automatic', label: 'Automatic' },
  { value: 'extreme-data-saver', label: 'Extreme Data Saver' },
  { value: 'data-saver', label: 'Data Saver' },
  { value: 'standard', label: 'Standard' },
  { value: 'high', label: 'High' },
] as const satisfies readonly { value: ScreenShareQualityMode; label: string }[];

function automaticTarget(estimate: NetworkQualitySnapshot): ScreenShareTargetMode {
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

export function screenShareQualityModes() {
  return modeOptions;
}

export function screenShareQualityModeForAccount(mode: DataSaverMode): ScreenShareQualityMode {
  if (mode === 'high') return 'high';
  if (mode === 'balanced') return 'standard';
  if (mode === 'data-saver') return 'data-saver';
  if (mode === 'extreme') return 'extreme-data-saver';
  return 'automatic';
}

export function screenShareQualityProfile(
  mode: ScreenShareQualityMode,
  estimate: NetworkQualitySnapshot,
): ScreenShareQualityProfile {
  const targetMode = mode === 'automatic' ? automaticTarget(estimate) : mode;
  const target = targets[targetMode];
  const label = mode === 'automatic' ? `Automatic · ${target.label}` : target.label;

  return {
    mode,
    label,
    targetLabel: `${target.height}p at ${target.maxFrameRate} fps`,
    maxHeight: target.height,
    maxFrameRate: target.maxFrameRate,
    maxBitrate: target.maxBitrate,
    width: target.width,
    height: target.height,
  };
}
