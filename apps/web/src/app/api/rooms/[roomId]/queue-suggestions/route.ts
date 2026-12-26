import { NextRequest } from 'next/server';
import { proxyRoomQueueSuggestions } from '../../room-queue-suggestions-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomQueueSuggestions(request, 'list', roomId);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomQueueSuggestions(request, 'create', roomId);
}
