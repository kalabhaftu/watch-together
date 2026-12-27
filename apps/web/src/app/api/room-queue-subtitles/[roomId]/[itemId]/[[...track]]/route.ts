import { NextRequest } from 'next/server';
import { proxyQueueSubtitle } from '../../../queue-subtitle-proxy';
import { proxySubtitleImport } from '../../../../subtitle-search/import-proxy';

type Context = { params: Promise<{ roomId: string; itemId: string; track?: string[] }> };
async function handle(request: NextRequest, context: Context) {
  const { roomId, itemId, track = [] } = await context.params;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (request.method === 'POST' && track.length === 1 && track[0] === 'import' &&
    uuid.test(roomId) && uuid.test(itemId)) {
    return proxySubtitleImport(request, `/room-queue-subtitles/${roomId.toLowerCase()}/${itemId.toLowerCase()}/import`);
  }
  if ((request.method === 'POST' && track.length) || (request.method === 'DELETE' && track.length !== 1))
    return new Response(null, { status: 404 });
  return proxyQueueSubtitle(request, [roomId, itemId, ...track]);
}
export { handle as GET, handle as POST, handle as DELETE };
