import type { NextRequest } from 'next/server';
import { proxyRoomLifecycle } from '../../room-lifecycle-proxy';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ roomId: string }> };
export async function GET(request: NextRequest, context: Context) {
  return proxyRoomLifecycle(request, (await context.params).roomId, false);
}
export async function PATCH(request: NextRequest, context: Context) {
  return proxyRoomLifecycle(request, (await context.params).roomId, true);
}
