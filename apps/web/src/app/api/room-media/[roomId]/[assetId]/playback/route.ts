import { NextRequest } from 'next/server';
import { proxyRoomMediaPlayback } from '../../../room-media-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; assetId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxyRoomMediaPlayback(request, await context.params);
}
