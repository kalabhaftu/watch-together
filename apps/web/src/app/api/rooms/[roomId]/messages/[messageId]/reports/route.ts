import { NextRequest } from 'next/server';
import { proxyRoomMessageReport } from '../../../../room-message-reports-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; messageId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { roomId, messageId } = await context.params;
  return proxyRoomMessageReport(request, roomId, messageId);
}
