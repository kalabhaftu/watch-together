import { NextRequest, NextResponse } from 'next/server';
import { proxyPrivateHlsStream, readHlsStreamRoute } from '../hls-stream-proxy';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function proxyMediaLibraryHls(
  request: NextRequest,
  assetId: string,
  segments: readonly string[],
): Promise<Response> {
  if (!UUID_PATTERN.test(assetId)) {
    return NextResponse.json({ message: 'HLS media path is not available.' }, {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
    });
  }
  const route = readHlsStreamRoute(`/media-library/${assetId.toLowerCase()}/hls`, segments);
  if (!route) {
    return NextResponse.json({ message: 'HLS media path is not available.' }, {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
    });
  }
  return proxyPrivateHlsStream(request, route);
}
