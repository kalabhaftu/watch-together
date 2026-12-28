import { NextRequest } from 'next/server';
import { proxyRoomBufferingPause } from '../../room-buffering-pause-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  return proxyRoomBufferingPause(request, (await context.params).roomId);
}

export async function PUT(request: NextRequest, context: Context) {
  return proxyRoomBufferingPause(request, (await context.params).roomId);
}
