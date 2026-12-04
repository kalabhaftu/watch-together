import { NextRequest } from 'next/server';
import { proxyRoomMediaSubtitleTrack } from '../../../../room-media-subtitle-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; assetId: string; subtitleId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxyRoomMediaSubtitleTrack(request, await context.params);
}
