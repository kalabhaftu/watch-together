import type { NextRequest } from 'next/server';
import { proxyAdminRooms } from '../../admin-rooms-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ roomId: string }> };

export async function PUT(request: NextRequest, context: Context) {
  const { roomId } = await context.params;
  return proxyAdminRooms(request, roomId);
}
