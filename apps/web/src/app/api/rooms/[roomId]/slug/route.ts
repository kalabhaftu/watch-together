import type { NextRequest } from 'next/server';
import { proxyRoomSlug } from '../../room-slug-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  return proxyRoomSlug(request, (await context.params).roomId, false);
}

export async function PATCH(request: NextRequest, context: Context) {
  return proxyRoomSlug(request, (await context.params).roomId, true);
}
