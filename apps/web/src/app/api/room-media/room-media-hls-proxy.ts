import { NextRequest, NextResponse } from 'next/server';
import { proxyPrivateHlsStream, readHlsStreamRoute } from '../hls-stream-proxy';
import { ROOM_MEDIA_UUID_PATTERN } from './room-media-proxy';

export async function proxyRoomMediaHls(
  request: NextRequest,
  roomId: string,
  assetId: string,
  segments: readonly string[],
): Promise<Response> {
  if (!ROOM_MEDIA_UUID_PATTERN.test(roomId) || !ROOM_MEDIA_UUID_PATTERN.test(assetId)) {
    return unavailable();
  }
  const route = readHlsStreamRoute(
    `/room-media/${roomId.toLowerCase()}/${assetId.toLowerCase()}/hls`,
    segments,
  );
  if (!route) return unavailable();
  return proxyPrivateHlsStream(request, route);
}

function unavailable(): Response {
  return NextResponse.json({ message: 'HLS media path is not available.' }, {
    status: 404,
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' },
  });
}
