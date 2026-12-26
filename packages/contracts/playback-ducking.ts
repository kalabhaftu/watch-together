/** Device-local playback attenuation while another room participant speaks. */
export const PLAYBACK_DUCKING_RELEASE_MS = 500;

export function getDuckedPlaybackVolume(userVolume: number, ducking: boolean): number {
  const normalized = Number.isFinite(userVolume) ? Math.max(0, Math.min(1, userVolume)) : 0;
  return normalized * (ducking ? 0.25 : 1);
}
