import { NextRequest } from 'next/server';
import { proxyRoomMediaHls } from '../../../../room-media-hls-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; assetId: string; segments?: string[] }> };

export async function GET(request: NextRequest, context: RouteContext): Promise<Response> {
  const { roomId, assetId, segments = [] } = await context.params;
  return proxyRoomMediaHls(request, roomId, assetId, segments);
}
