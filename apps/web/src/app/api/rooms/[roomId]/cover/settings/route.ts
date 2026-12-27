import { NextRequest } from 'next/server';
import { proxyRoomCover } from '../../../room-cover-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function GET(request: NextRequest, context: { params: Promise<{ roomId: string }> }) {
  return proxyRoomCover(request, (await context.params).roomId, true);
}
