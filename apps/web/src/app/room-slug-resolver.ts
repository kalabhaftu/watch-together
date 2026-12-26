import type { NextRequest } from 'next/server';
import { normalizeRoomSlug, readRoomSlugResolution } from '../../../../packages/contracts/room-slug';
import { buildApiUrl, readSessionCookie } from './api/proxy-http';
import { readRoomMessageReportJson } from './api/rooms/room-message-report-response';

export async function resolveRoomSlug(request: NextRequest, rawSlug: string) {
  const slug = normalizeRoomSlug(rawSlug);
  if (!slug || slug !== rawSlug) return { status: 404 as const };
  const cookie = readSessionCookie(request);
  if (!cookie) return { status: 401 as const };
  const endpoint = buildApiUrl(`/room-slugs/${slug}`);
  if (!endpoint) return { status: 503 as const };
  let response: Response;
  try {
    response = await fetch(endpoint, {
      headers: { accept: 'application/json', cookie }, cache: 'no-store', redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch { return { status: 503 as const }; }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    if (response.status === 401) return { status: 401 as const };
    if (response.status === 403 || response.status === 404) return { status: 404 as const };
    if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      const seconds = retryAfter && /^\d{1,4}$/u.test(retryAfter) ? Number(retryAfter) : 0;
      return { status: 429 as const, retryAfter: String(seconds >= 1 && seconds <= 3600 ? seconds : 60) };
    }
    return { status: 503 as const };
  }
  const result = readRoomSlugResolution(await readRoomMessageReportJson(response, 1024));
  return result ? { status: 200 as const, roomId: result.roomId } : { status: 503 as const };
}
