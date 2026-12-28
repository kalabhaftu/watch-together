import { NextResponse } from 'next/server';
import { readLimitedJson } from '../proxy-http';

export async function playbackCompletionError(upstream: Response): Promise<NextResponse | null> {
  if (upstream.status !== 409) return null;
  let payload: unknown;
  try {
    payload = await readLimitedJson(upstream, 4_096);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object' || !('code' in payload) || payload.code !== 'QUEUE_ITEM_NOT_PLAYABLE') {
    return null;
  }
  return NextResponse.json(
    { message: 'The next queued video is unavailable. Remove or replace it before continuing.' },
    { status: 409, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } },
  );
}
