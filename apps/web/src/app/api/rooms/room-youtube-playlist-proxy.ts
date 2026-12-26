import { NextRequest } from 'next/server';
import {
  isYouTubePlaylistId,
  isYouTubePlaylistPageToken,
  readYouTubePlaylistPage,
} from '../../../../../../packages/contracts/youtube-playlist';
import { buildApiUrl, proxyJson, readSessionCookie, requestOriginMatches } from '../proxy-http';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { ID_PATTERN } from './room-proxy-utils';
import { readRoomMessageReportJson } from './room-message-report-response';

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 401 ? 'Sign in to browse playlists.'
    : status === 403 ? 'Only the room owner can browse playlists here.'
      : status === 404 ? 'This room or playlist is not available.'
        : status === 429 ? 'Playlist request limit reached. Try again later.'
          : status === 400 ? 'Check the playlist link and page token.'
            : 'Playlist browsing is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/u.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

export async function proxyYouTubePlaylist(request: NextRequest, rawRoomId: string, playlistId: string) {
  if (!ID_PATTERN.test(rawRoomId) || !isYouTubePlaylistId(playlistId)) return errorResponse(404);
  const params = request.nextUrl.searchParams;
  const pageToken = params.get('pageToken');
  if ([...params.keys()].some((key) => key !== 'pageToken') || params.getAll('pageToken').length > 1 ||
    (pageToken !== null && !isYouTubePlaylistPageToken(pageToken))) return errorResponse(400);
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
    (origin !== null && !requestOriginMatches(request, origin))) return errorResponse(403);
  if (await hasUnexpectedBody(request)) return errorResponse(415);
  const endpoint = buildApiUrl(`/rooms/${rawRoomId.toLowerCase()}/queue/youtube-playlist/${playlistId}`);
  if (!endpoint) return errorResponse(503);
  if (pageToken) endpoint.searchParams.set('pageToken', pageToken);
  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status, upstream.headers.get('retry-after'));
  }
  const payload = await readRoomMessageReportJson(upstream, 256 * 1024);
  const page = readYouTubePlaylistPage(payload, playlistId);
  if (!page) return errorResponse(503);
  return proxyJson(page);
}
