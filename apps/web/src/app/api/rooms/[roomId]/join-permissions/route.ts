import { NextRequest } from 'next/server';
import { proxyRoomJoinPermissions } from '../../room-join-permissions-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type RouteContext = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxyRoomJoinPermissions(request, (await context.params).roomId);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return proxyRoomJoinPermissions(request, (await context.params).roomId);
}
