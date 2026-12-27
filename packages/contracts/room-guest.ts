import { readPlaybackResponse } from './room-playback';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function readGuestRoomId(value: unknown): string | null {
  if (!value || typeof value !== 'object' || !('roomId' in value)) return null;
  return typeof value.roomId === 'string' && uuid.test(value.roomId) ? value.roomId : null;
}

export function isGuestRoomId(value: string): boolean {
  return uuid.test(value);
}

export function readGuestRoom(value: unknown, id: string) {
  if (!value || typeof value !== 'object' || !('room' in value) || !value.room || typeof value.room !== 'object') return null;
  const { room } = value;
  if (!('id' in room) || room.id !== id || !('name' in room) || typeof room.name !== 'string' || !room.name || room.name.length > 160) return null;
  const revision = 'coverRevision' in room ? room.coverRevision : null;
  if (revision !== null && (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 || revision > 2_147_483_647)) return null;
  if (!('sourceUnavailable' in value) || typeof value.sourceUnavailable !== 'boolean' || !('youTubeVideoId' in value)) return null;
  if (!('canControlPlayback' in value) || typeof value.canControlPlayback !== 'boolean') return null;
  const videoId = value.youTubeVideoId;
  if (videoId !== null && (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId))) return null;
  const snapshot = readPlaybackResponse(value, id);
  if (!snapshot || (snapshot.playback && snapshot.playback.source.kind !== 'url')) return null;
  return { room: { id, name: room.name, coverRevision: revision }, ...snapshot, sourceUnavailable: value.sourceUnavailable, youTubeVideoId: videoId, canControlPlayback: value.canControlPlayback };
}
