import { roomMediaAssetIdFromPlaybackUrl, roomMediaPlaybackPath } from '../../../../../../packages/contracts/room-media';

/** Only the room's own authenticated HLS master can fall back to its original file. */
export function roomPrivateHlsOriginalUrl(sourceUrl: string | null, roomId: string): string | null {
  if (!sourceUrl || typeof window === 'undefined') return null;
  try {
    const source = new URL(sourceUrl, window.location.origin);
    if (source.origin !== window.location.origin || source.username || source.password || source.search || source.hash ||
      !source.pathname.endsWith('/hls/master.m3u8')) return null;
    const assetId = roomMediaAssetIdFromPlaybackUrl(source.href, roomId);
    return assetId ? new URL(roomMediaPlaybackPath(roomId, assetId), source.origin).href : null;
  } catch {
    return null;
  }
}
