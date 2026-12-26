import type { NextRequest } from 'next/server';
import { proxyRoomTitleColor } from '../../room-title-color-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  return proxyRoomTitleColor(request, (await context.params).roomId, false);
}

export async function PATCH(request: NextRequest, context: Context) {
  return proxyRoomTitleColor(request, (await context.params).roomId, true);
}
