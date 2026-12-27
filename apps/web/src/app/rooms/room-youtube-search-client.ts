import { readYouTubeSearchQuery, readYouTubeSearchResponse } from '../../../../../packages/contracts/youtube-search';
import { roomRequest, RoomRequestError } from '../room-request';

export async function searchRoomYouTube(roomId: string, input: string) {
  const query = readYouTubeSearchQuery(input);
  if (!query) throw new RoomRequestError('Enter a valid search query.', 400);
  const params = new URLSearchParams({ q: query });
  const payload = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/queue/youtube-search?${params}`, 'GET',
  );
  const result = readYouTubeSearchResponse(payload);
  if (!result) throw new RoomRequestError('The search service returned an unexpected response.', 502);
  return result;
}

export async function fetchRoomYouTubeFeed(roomId: string) {
  const payload = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue/youtube-feed`, 'GET');
  const result = readYouTubeSearchResponse(payload);
  if (!result) throw new RoomRequestError('The feed service returned an unexpected response.', 502);
  return result;
}
