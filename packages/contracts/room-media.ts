const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAYBACK_PATH_PATTERN = /^\/api\/room-media\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/playback$/i;
const HLS_MASTER_PATH_PATTERN = /^\/api\/room-media\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/hls\/master\.m3u8$/i;

export function roomMediaPlaybackPath(roomId: string, assetId: string): string {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(assetId)) {
    throw new TypeError('Room and media asset identifiers must be UUIDs.');
  }
  return `/api/room-media/${roomId.toLowerCase()}/${assetId.toLowerCase()}/playback`;
}

export function roomMediaHlsMasterPath(roomId: string, assetId: string): string {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(assetId)) {
    throw new TypeError('Room and media asset identifiers must be UUIDs.');
  }
  return `/api/room-media/${roomId.toLowerCase()}/${assetId.toLowerCase()}/hls/master.m3u8`;
}

export function roomMediaAssetIdFromPlaybackUrl(value: unknown, expectedRoomId: string): string | null {
  if (typeof value !== 'string' || value.length > 2_048 || !UUID_PATTERN.test(expectedRoomId)) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    const match = PLAYBACK_PATH_PATTERN.exec(url.pathname) ?? HLS_MASTER_PATH_PATTERN.exec(url.pathname);
    if (!match || !UUID_PATTERN.test(match[1]!) || !UUID_PATTERN.test(match[2]!)) return null;
    if (match[1]!.toLowerCase() !== expectedRoomId.toLowerCase()) return null;
    return match[2]!.toLowerCase();
  } catch {
    return null;
  }
}
