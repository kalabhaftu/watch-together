import { NextRequest } from 'next/server';
import { proxyRoomScreenings } from '../../scheduled-screenings-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomScreenings(request, 'list', roomId);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return proxyRoomScreenings(request, 'create', roomId);
}
