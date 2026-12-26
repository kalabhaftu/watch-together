import { NextRequest } from 'next/server';
import { proxyRoomQueueImport } from '../../../room-queue-import-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomQueueImport(request, roomId);
}
