import { NextResponse, type NextRequest } from 'next/server';
import { readWatchlistEtag } from '../watchlist-conditional';

export function forwardWatchlistCondition(request: NextRequest, headers: Headers) {
  const tag = readWatchlistEtag(request.headers.get('if-none-match'));
  if (tag) headers.set('if-none-match', tag);
}

export function watchlistConditionalHeaders(upstream: Response): Headers {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
  const tag = readWatchlistEtag(upstream.headers.get('etag'));
  if (tag) headers.set('ETag', tag);
  return headers;
}

export function watchlistNotModified(request: NextRequest, upstream: Response): Response | null {
  if (upstream.status !== 304) return null;
  const tag = readWatchlistEtag(upstream.headers.get('etag'));
  if (!tag || tag !== readWatchlistEtag(request.headers.get('if-none-match'))) {
    return NextResponse.json({ message: 'The watchlist service returned an unexpected response.' }, {
      status: 502, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
    });
  }
  return new NextResponse(null, { status: 304, headers: watchlistConditionalHeaders(upstream) });
}
