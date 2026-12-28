import type { DataSaverMode } from '../../../../../packages/contracts/account-settings';
import type { AdaptiveNetworkQualityCap } from '../../../../../packages/contracts/hls-playback';

/** Limit automatic selection while leaving manual quality choices available. */
export function dashAutomaticMaxHeight(mode: DataSaverMode, cap: AdaptiveNetworkQualityCap | null): number {
  if (mode === 'high') return Infinity;
  const modeLimit = mode === 'balanced' ? 720 : mode === 'data-saver' ? 480 : mode === 'extreme' || mode === 'audio-only' ? 240 : Infinity;
  return Math.min(modeLimit, cap?.maxHeight ?? Infinity);
}
