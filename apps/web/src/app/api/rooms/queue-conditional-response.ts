import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { proxyJson } from '../proxy-http';

/** Call only after the API has authorized the request and the queue has been validated. */
export function queueConditionalResponse(request: NextRequest, queue: unknown, status: number) {
  const tag = `"${createHash('sha256').update(JSON.stringify(queue)).digest('hex')}"`;
  const headers = { 'Cache-Control': 'no-store', Vary: 'Cookie', ETag: tag };
  if (status === 200 && request.headers.get('if-none-match') === tag) {
    return new NextResponse(null, { status: 304, headers });
  }
  return proxyJson(queue, status, headers);
}
