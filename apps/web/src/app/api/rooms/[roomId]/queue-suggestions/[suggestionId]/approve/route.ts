import { NextRequest } from 'next/server';
import { proxyRoomQueueSuggestions } from '../../../../room-queue-suggestions-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; suggestionId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { roomId, suggestionId } = await context.params;
  return proxyRoomQueueSuggestions(request, 'approve', roomId, suggestionId);
}
