export const ROOM_HLS_MAX_FILE_BYTES = 4 * 1024 * 1024;
export const ROOM_HLS_MAX_PLAYLIST_BYTES = 64 * 1024;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const MASTER_PATH = new RegExp(`^/api/room-hls/(${UUID})/(${UUID})/master\\.m3u8$`);

export function roomHlsMasterPath(roomId: string, sessionId: string): string | null {
  const path = `/api/room-hls/${roomId}/${sessionId}/master.m3u8`;
  return MASTER_PATH.test(path) ? path : null;
}

export function readRoomHlsMasterPath(value: unknown): { roomId: string; sessionId: string } | null {
  if (typeof value !== 'string') return null;
  const match = MASTER_PATH.exec(value);
  return match ? { roomId: match[1]!, sessionId: match[2]! } : null;
}

export function roomHlsFileType(name: string): 'application/vnd.apple.mpegurl' | 'video/mp4' | null {
  if (name === 'master.m3u8' || /^playlist-[1-9]\d{0,3}\.m3u8$/.test(name)) return 'application/vnd.apple.mpegurl';
  if (/^(?:init-[1-9]\d{0,3}|segment-[1-9]\d{0,3}-\d{1,12})\.m4s$/.test(name)) return 'video/mp4';
  return null;
}

export function isSafeRoomHlsPlaylist(bytes: Uint8Array): boolean {
  if (bytes.byteLength > ROOM_HLS_MAX_PLAYLIST_BYTES) return false;
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return false; }
  const lines = text.split(/\r?\n/);
  if (lines[0] !== '#EXTM3U' || lines.length > 512) return false;
  const tags = /^(?:#EXTM3U|#EXT-X-(?:VERSION|STREAM-INF|MEDIA|TARGETDURATION|MEDIA-SEQUENCE|MAP|ENDLIST|PLAYLIST-TYPE|INDEPENDENT-SEGMENTS|DISCONTINUITY|PROGRAM-DATE-TIME)|#EXTINF)(?::|$)/;
  return lines.every((line) => {
    if (!line) return true;
    if (!line.startsWith('#')) return roomHlsFileType(line) !== null;
    if (!tags.test(line) || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(line) ||
      /(?:\:\/\/|\/\/|\\|\.\.|\?)/.test(line)) return false;
    if (/URI\s*=/i.test(line)) {
      const uri = /(?:^|[:,])URI="([^"]+)"/i.exec(line);
      if (!uri || !roomHlsFileType(uri[1]!)) return false;
      if ((line.match(/URI\s*=/gi) ?? []).length !== 1) return false;
    }
    return true;
  });
}
