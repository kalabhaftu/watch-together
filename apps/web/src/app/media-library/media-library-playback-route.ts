const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAYBACK_PATH_PATTERN = /^\/media-library\/playback\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function mediaLibraryPlaybackPath(assetId: string): string {
  if (!UUID_PATTERN.test(assetId)) throw new TypeError('Media identifier must be a UUID.');
  return `/media-library/playback/${assetId.toLowerCase()}`;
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
