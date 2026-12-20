import { NextRequest } from 'next/server';
import { getSharedBrowserSession, startSharedBrowserSession } from '../../../shared-browser-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return getSharedBrowserSession(request, roomId);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return startSharedBrowserSession(request, roomId);
}
