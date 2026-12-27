import { NextRequest } from 'next/server';
import { proxyRoomYouTubeSearch } from '../../../room-youtube-search-proxy';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await context.params;
  return proxyRoomYouTubeSearch(request, roomId, true);
}
