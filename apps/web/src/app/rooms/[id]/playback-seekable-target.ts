export function seekablePlaybackTarget(video: HTMLVideoElement, target: number): number | null {
  if (!Number.isFinite(target)) return null;
  try {
    const ranges = video.seekable;
    for (let index = 0; index < ranges.length; index += 1) {
      const start = ranges.start(index);
      const end = ranges.end(index);
      if (target >= start - 0.05 && target <= end + 0.05) return Math.max(start, Math.min(end, target));
    }
  } catch {
    // The media timeline may have changed while it was being inspected.
  }
  return null;
}
