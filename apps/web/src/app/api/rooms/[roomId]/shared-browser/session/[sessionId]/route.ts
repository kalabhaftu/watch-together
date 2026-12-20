import { NextRequest } from 'next/server';
import { stopSharedBrowserSession } from '../../../../shared-browser-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; sessionId: string }> };

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { roomId, sessionId } = await context.params;
  return stopSharedBrowserSession(request, roomId, sessionId);
}
