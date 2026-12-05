const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAYBACK_PATH_PATTERN = /^\/media-library\/playback\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const MAX_RESUME_POSITION_MS = 7 * 24 * 60 * 60 * 1_000;

export function mediaLibraryPlaybackPath(assetId: string): string {
  if (!UUID_PATTERN.test(assetId)) throw new TypeError('Media identifier must be a UUID.');
  return `/media-library/playback/${assetId.toLowerCase()}`;
}

export function mediaLibraryPlaybackResumePath(assetId: string, positionMs: number): string {
  if (!Number.isSafeInteger(positionMs) || positionMs <= 0 || positionMs > MAX_RESUME_POSITION_MS) {
    throw new TypeError('Resume position must be a bounded positive integer.');
  }
  return `${mediaLibraryPlaybackPath(assetId)}?positionMs=${positionMs}`;
}

export function readMediaLibraryPlaybackResumePosition(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/u.test(value)) return null;
  const positionMs = Number(value);
  return Number.isSafeInteger(positionMs) && positionMs <= MAX_RESUME_POSITION_MS ? positionMs : null;
}

export function mediaLibraryPlaybackAssetIdFromHistoryUrl(sourceUrl: string, appOrigin: string): string | null {
  try {
    const source = new URL(sourceUrl);
    const expectedOrigin = new URL(appOrigin).origin;
    const match = PLAYBACK_PATH_PATTERN.exec(source.pathname);
    return source.origin === expectedOrigin && !source.search && !source.hash && match
      ? match[1]!.toLowerCase()
      : null;
  } catch {
    return null;
  }
}
