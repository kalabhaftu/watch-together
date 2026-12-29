/** Compare positions across a loop boundary using the shorter distance. */
export function playbackPositionDrift(target: number, current: number, loopDuration: number | null): number {
  const drift = target - current;
  if (loopDuration === null || !Number.isFinite(loopDuration) || loopDuration <= 0) return drift;
  return ((drift + loopDuration / 2) % loopDuration + loopDuration) % loopDuration - loopDuration / 2;
}
