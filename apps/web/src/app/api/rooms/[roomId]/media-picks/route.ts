import type { NextRequest } from 'next/server';
import { proxyRoomMediaPicks } from '../../room-media-picks-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  return proxyRoomMediaPicks(request, (await context.params).roomId, false);
}

export async function PUT(request: NextRequest, context: Context) {
  return proxyRoomMediaPicks(request, (await context.params).roomId, true);
}
