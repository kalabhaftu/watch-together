import { NextRequest } from 'next/server';
import { proxyRoomModerators } from '../../../room-moderators-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function PUT(request: NextRequest, context: { params: Promise<{ roomId: string; userId: string }> }) {
  const { roomId, userId } = await context.params;
  return proxyRoomModerators(request, roomId, userId);
}
