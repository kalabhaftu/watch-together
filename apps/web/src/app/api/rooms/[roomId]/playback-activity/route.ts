import type { NextRequest } from 'next/server';
import { proxyRoomPlaybackActivity } from '../../room-playback-activity-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  const { roomId } = await context.params;
  return proxyRoomPlaybackActivity(request, roomId);
}
