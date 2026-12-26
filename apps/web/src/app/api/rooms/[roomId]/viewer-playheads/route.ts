import type { NextRequest } from 'next/server';
import { proxyRoomViewerPlayheads } from '../../room-viewer-playheads-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) {
  return proxyRoomViewerPlayheads(request, (await context.params).roomId, 'GET');
}

export async function PUT(request: NextRequest, context: Context) {
  return proxyRoomViewerPlayheads(request, (await context.params).roomId, 'PUT');
}

export async function DELETE(request: NextRequest, context: Context) {
  return proxyRoomViewerPlayheads(request, (await context.params).roomId, 'DELETE');
}
