import { NextRequest } from 'next/server';
import { proxyWatchHistoryItem } from '../watch-history-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyWatchHistoryItem(request, id);
}
