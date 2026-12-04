import { NextRequest } from 'next/server';
import { proxyRoomMediaSubtitles } from '../../../room-media-subtitle-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; assetId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxyRoomMediaSubtitles(request, await context.params);
}
