import type { DataSaverMode } from './account-settings';
import type { NetworkQualitySnapshot } from './network-quality';

export type AdaptiveNetworkQualityCap = {
  maxHeight: 144 | 240 | 480;
  reason: 'slow-network' | 'limited-network' | 'browser-data-saver';
};

export type HlsAudioTrack = {
  id: number;
  name: string;
  language: string;
  label: string;
};

type HlsAudioTrackMetadata = {
  id: number;
  name: string;
  lang?: string;
};

export type HlsQualityMode = Exclude<DataSaverMode, 'audio-only'> | `level:${number}`;
export type HlsQualitySelection = 'account' | HlsQualityMode;

export type HlsQualityLevel = {
  id: number;
  height: number;
  bitrate: number;
  label: string;
};

type HlsQualityController = {
  currentLevel: number;
  autoLevelCapping: number;
};

export function readAdaptiveNetworkQualityCap(
  estimate: NetworkQualitySnapshot,
): AdaptiveNetworkQualityCap | null {
  if (estimate.state !== 'available' || !estimate.online) return null;

  const effectiveType = estimate.effectiveType?.toLowerCase();
  if (effectiveType === 'slow-2g' || (estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.25)) {
    return { maxHeight: 144, reason: 'slow-network' };
  }
  const verySlowDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.5;
  if (effectiveType === '2g' || verySlowDownlink) {
    return { maxHeight: 240, reason: 'slow-network' };
  }
  if (estimate.saveData) return { maxHeight: 480, reason: 'browser-data-saver' };

  const limitedDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps < 1.5;
  if (effectiveType === '3g' || limitedDownlink) {
    return { maxHeight: 480, reason: 'limited-network' };
  }
  return null;
}

export function isHlsMediaSourceUrl(value: string): boolean {
  try {
    const url = value.startsWith('/') && !value.startsWith('//')
      ? new URL(value, 'https://watch.invalid') : new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.pathname.toLowerCase().endsWith('.m3u8');
  } catch {
    return false;
  }
}

export function readHlsAudioTracks(tracks: readonly HlsAudioTrackMetadata[]): HlsAudioTrack[] {
  return tracks.map(({ id, name, lang }) => {
    const normalizedName = name.trim();
    const language = lang?.trim() ?? '';
    const label = normalizedName && language && normalizedName.toLowerCase() !== language.toLowerCase()
      ? `${normalizedName} · ${language}`
      : normalizedName || language || `Audio ${id + 1}`;

    return { id, name: normalizedName, language, label };
  });
}

export function qualityLabel(height: number, bitrate: number): string {
  const resolution = height > 0 ? `${height}p` : 'Audio-only';
  let rate = '';
  if (bitrate > 0) {
    rate = bitrate >= 1_000_000
      ? `${(bitrate / 1_000_000).toFixed(1)} Mbps`
      : `${Math.round(bitrate / 1_000)} Kbps`;
  }
  return rate ? `${resolution} · ${rate}` : resolution;
}

export function applyQualityMode(
  player: HlsQualityController,
  levels: HlsQualityLevel[],
  mode: HlsQualityMode,
  networkCap: AdaptiveNetworkQualityCap | null,
): void {
  if (mode === 'auto') {
    applyAutomaticLevelCap(player, levels, networkCap?.maxHeight ?? null);
    return;
  }

  if (mode === 'high') {
    player.autoLevelCapping = -1;
    player.currentLevel = levels.at(-1)?.id ?? -1;
    return;
  }

  if (mode === 'balanced' || mode === 'data-saver' || mode === 'extreme') {
    const modeMaxHeight = mode === 'balanced' ? 720 : mode === 'data-saver' ? 480 : 144;
    const maxHeight = networkCap ? Math.min(modeMaxHeight, networkCap.maxHeight) : modeMaxHeight;
    applyAutomaticLevelCap(player, levels, maxHeight);
    return;
  }

  const manualLevel = Number(mode.slice('level:'.length));
  if (Number.isInteger(manualLevel) && levels.some((level) => level.id === manualLevel)) {
    player.autoLevelCapping = -1;
    player.currentLevel = manualLevel;
  }
}

export function networkCapTightensMode(
  mode: HlsQualityMode,
  networkCap: AdaptiveNetworkQualityCap | null,
): boolean {
  if (!networkCap || mode === 'high' || mode.startsWith('level:')) return false;
  if (mode === 'auto') return true;
  const modeMaxHeight = mode === 'balanced' ? 720 : mode === 'data-saver' ? 480 : 144;
  return networkCap.maxHeight < modeMaxHeight;
}

export function accountQualitySelection(
  mode: HlsQualitySelection,
  accountMode: DataSaverMode,
): HlsQualityMode {
  // Audio-only requires a separate authorized source. Video players use the lowest target when it is unavailable.
  return mode === 'account' ? (accountMode === 'audio-only' ? 'extreme' : accountMode) : mode;
}

function applyAutomaticLevelCap(
  player: HlsQualityController,
  levels: HlsQualityLevel[],
  maxHeight: number | null,
): void {
  if (maxHeight === null) {
    player.autoLevelCapping = -1;
  } else {
    const cappedLevels = levels.filter((level) => level.height > 0 && level.height <= maxHeight);
    player.autoLevelCapping = cappedLevels.at(-1)?.id ?? levels[0]?.id ?? -1;
  }
  player.currentLevel = -1;
}
