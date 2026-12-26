import { NextRequest } from 'next/server';
import { proxyRoomChatClear } from '../../room-chat-clear-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await context.params;
  return proxyRoomChatClear(request, roomId);
}
