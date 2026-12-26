import {
  isRoomPlaybackActivityCursor, readRoomPlaybackActivityPage,
} from '../../../../../../packages/contracts/room-playback-activity';

export async function loadRoomPlaybackActivity(roomId: string, before: string | null, signal: AbortSignal) {
  if (before !== null && !isRoomPlaybackActivityCursor(before)) throw new Error('Invalid activity cursor.');
  const query = new URLSearchParams({ limit: '30' });
  if (before) query.set('before', before);
  const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/playback-activity?${query}`, {
    credentials: 'same-origin', cache: 'no-store', signal,
  });
  if (!response.ok) throw new Error('Playback activity is unavailable.');
  const page = readRoomPlaybackActivityPage(await response.json() as unknown);
  if (!page || page.events.length > 30 || (before && page.nextCursor === before)) throw new Error('Invalid activity response.');
  return page;
}
