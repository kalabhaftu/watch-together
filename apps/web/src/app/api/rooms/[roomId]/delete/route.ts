import type { NextRequest } from 'next/server';
import { proxyRoomDeletion } from '../../room-deletion-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function DELETE(request: NextRequest, context: { params: Promise<{ roomId: string }> }) {
  return proxyRoomDeletion(request, (await context.params).roomId);
}
