import type { NextRequest } from 'next/server';
import { resolveRoomSlug } from '../../room-slug-resolver';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: Context) {
  const { slug } = await context.params;
  const result = await resolveRoomSlug(request, slug);
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie', 'Referrer-Policy': 'no-referrer' });
  if (result.status === 200) {
    headers.set('Location', `/rooms/${result.roomId}`);
    return new Response(null, { status: 303, headers });
  }
  if (result.status === 401) {
    headers.set('Location', `/login?next=${encodeURIComponent(`/r/${slug}`)}`);
    return new Response(null, { status: 303, headers });
  }
  headers.set('Content-Type', 'text/plain; charset=utf-8');
  if (result.status === 429) {
    headers.set('Retry-After', result.retryAfter);
    return new Response('Too many room link requests. Try again later.', { status: 429, headers });
  }
  return new Response(result.status === 404 ? 'Room link unavailable.' : 'Room link temporarily unavailable.', {
    status: result.status, headers,
  });
}
