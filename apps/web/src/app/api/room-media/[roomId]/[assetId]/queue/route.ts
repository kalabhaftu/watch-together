import { NextRequest } from 'next/server';
import { proxyQueueRoomMedia } from '../../../room-media-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; assetId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  return proxyQueueRoomMedia(request, await context.params);
}
