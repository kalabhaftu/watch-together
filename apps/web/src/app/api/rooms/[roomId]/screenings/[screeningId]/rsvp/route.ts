import { NextRequest } from 'next/server';
import { proxyRoomScreenings } from '../../../../scheduled-screenings-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; screeningId: string }> };

export async function PUT(request: NextRequest, context: RouteContext) {
  const { roomId, screeningId } = await context.params;
  return proxyRoomScreenings(request, 'respond', roomId, screeningId);
}
