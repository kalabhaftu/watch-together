import type { NextRequest } from 'next/server';
import { isYouTubeVideoId, readYouTubeEmbedEligibility } from '../../../../../../../../../packages/contracts/youtube-playback';
import { isGuestRoomId } from '../../../../../../../../../packages/contracts/room-guest';
import { buildApiUrl, proxyJson, requestPublicOrigin } from '../../../../proxy-http';
import { guestCookieHeader } from '../../../guest-cookie';

export async function GET(request: NextRequest, { params }: { params: Promise<{ action: string; videoId: string }> }) {
  const { action: roomId, videoId } = await params;
  if (!isGuestRoomId(roomId) || !isYouTubeVideoId(videoId)) return proxyJson({ message: 'YouTube video not found.' }, 404);
  const origin = requestPublicOrigin(request);
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return proxyJson({ message: 'Request denied.' }, 403);
  const cookie = guestCookieHeader(request);
  if (!cookie) return proxyJson({ message: 'A guest invitation is required.' }, 401);
  const url = buildApiUrl(`/room-guest/${roomId}/youtube/${videoId}`);
  if (!url) return proxyJson({ message: 'The room service is unavailable.' }, 503);
  try {
    const response = await fetch(url, {
      headers: { cookie, Origin: origin },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return proxyJson({ message: 'Could not check the room video.' }, response.status);
    const result = readYouTubeEmbedEligibility(await response.json());
    return result ? proxyJson(result) : proxyJson({ message: 'Could not check the room video.' }, 502);
  } catch {
    return proxyJson({ message: 'Could not check the room video.' }, 503);
  }
}
