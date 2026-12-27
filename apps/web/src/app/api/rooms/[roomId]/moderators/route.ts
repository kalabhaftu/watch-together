import { NextRequest } from 'next/server';
import { proxyRoomModerators } from '../../room-moderators-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function GET(request: NextRequest, context: { params: Promise<{ roomId: string }> }) {
  return proxyRoomModerators(request, (await context.params).roomId);
}
