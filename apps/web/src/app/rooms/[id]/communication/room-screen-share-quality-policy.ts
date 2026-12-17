import {
  getBrowser,
  ScreenSharePresets,
  type ScreenShareCaptureOptions,
  type VideoEncoding,
} from 'livekit-client';
import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';
import {
  screenShareQualityModeForAccount,
  screenShareQualityModes,
  screenShareQualityProfile,
  type ScreenShareQualityMode,
  type ScreenShareQualityProfile,
} from '../../../../../../../packages/contracts/screen-share-quality';

export type RoomScreenShareQualityMode = ScreenShareQualityMode;
export type RoomScreenShareQualityProfile = ScreenShareQualityProfile & {
  resolution: NonNullable<ScreenShareCaptureOptions['resolution']>;
  screenShareEncoding: VideoEncoding;
};

export const roomScreenShareQualityModes = screenShareQualityModes;
export const roomScreenShareQualityModeForAccount = screenShareQualityModeForAccount;

export function roomScreenShareQualityProfile(
  mode: RoomScreenShareQualityMode,
  estimate: NetworkQualitySnapshot,
): RoomScreenShareQualityProfile {
  const profile = screenShareQualityProfile(mode, estimate);
  return {
    ...profile,
    targetLabel: `${profile.maxHeight}p at ${profile.maxFrameRate} fps`,
    resolution: {
      width: profile.width,
      height: profile.height,
      frameRate: profile.maxFrameRate,
    },
    screenShareEncoding: {
      maxBitrate: profile.maxBitrate,
      maxFramerate: profile.maxFrameRate,
      priority: ScreenSharePresets.h720fps15.encoding.priority,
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
