import { NextRequest } from 'next/server';
import { proxyRoomPlaybackPermissions } from '../../room-playback-permissions-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomPlaybackPermissions(request, roomId);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomPlaybackPermissions(request, roomId);
}
