import {
  readRoomMessagePlaybackTimeIds, readRoomMessagePlaybackTimeList,
} from '../../../../../../packages/contracts/room-message-playback-time';

export class RoomMessagePlaybackTimeRequestError extends Error {
  constructor(readonly status: number) {
    super('Message playback times are unavailable.');
  }
}

export async function loadRoomMessagePlaybackTimes(roomId: string, ids: string[], signal: AbortSignal) {
  const normalized = readRoomMessagePlaybackTimeIds(ids.join(','));
  if (!normalized) throw new Error('Invalid message IDs.');
  const query = new URLSearchParams({ ids: normalized.join(',') });
  const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/message-playback-times?${query}`, {
    credentials: 'same-origin', cache: 'no-store', signal,
  });
  if (!response.ok) throw new RoomMessagePlaybackTimeRequestError(response.status);
  const list = readRoomMessagePlaybackTimeList(await response.json() as unknown);
  const requested = new Set(normalized);
  if (!list || !list.items.every((item) => requested.has(item.messageId))) throw new Error('Invalid playback times.');
  return list.items;
}
