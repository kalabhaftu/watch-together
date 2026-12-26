import { NextRequest } from 'next/server';
import { proxyQueueSubtitle } from '../../../queue-subtitle-proxy';

type Context = { params: Promise<{ roomId: string; itemId: string; track?: string[] }> };
async function handle(request: NextRequest, context: Context) {
  const { roomId, itemId, track = [] } = await context.params;
  if ((request.method === 'POST' && track.length) || (request.method === 'DELETE' && track.length !== 1))
    return new Response(null, { status: 404 });
  return proxyQueueSubtitle(request, [roomId, itemId, ...track]);
}
export { handle as GET, handle as POST, handle as DELETE };
