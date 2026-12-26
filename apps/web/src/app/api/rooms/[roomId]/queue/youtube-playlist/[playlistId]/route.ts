import { NextRequest } from 'next/server';
import { proxyYouTubePlaylist } from '../../../../room-youtube-playlist-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; playlistId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { roomId, playlistId } = await context.params;
  return proxyYouTubePlaylist(request, roomId, playlistId);
}
