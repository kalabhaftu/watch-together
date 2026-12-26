import {
  isYouTubePlaylistId,
  isYouTubePlaylistPageToken,
  readYouTubePlaylistPage,
  type YouTubePlaylistPage,
} from '../../../../../packages/contracts/youtube-playlist';
import { roomRequest, RoomRequestError } from '../room-request';

export async function loadRoomYouTubePlaylist(
  roomId: string,
  playlistId: string,
  pageToken: string | null,
): Promise<YouTubePlaylistPage> {
  if (!isYouTubePlaylistId(playlistId) || (pageToken !== null && !isYouTubePlaylistPageToken(pageToken))) {
    throw new RoomRequestError('Check the playlist link and page token.', 400);
  }
  const query = pageToken === null ? '' : `?${new URLSearchParams({ pageToken })}`;
  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/queue/youtube-playlist/${encodeURIComponent(playlistId)}${query}`,
    'GET',
  );
  const page = readYouTubePlaylistPage(result, playlistId);
  if (!page) {
    throw new RoomRequestError('The playlist service returned an unexpected response.', 502);
  }
  return page;
}
