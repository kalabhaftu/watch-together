import { NextRequest, NextResponse } from 'next/server';
import { readProfilePhotoAvailabilityResponse } from '../../../../../../../../packages/contracts/profile-photos';
import { buildApiUrl, readSessionCookie } from '../../../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ userId: string }> };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function privateHeaders(): Headers {
  return new Headers({
    'Cache-Control': 'private, no-store',
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
  });
}

function json(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: privateHeaders() });
}

export async function GET(request: NextRequest, context: RouteContext): Promise<Response> {
  const { userId } = await context.params;
  if (!UUID_PATTERN.test(userId)) return json({ message: 'The profile photo request is invalid.' }, 400);
  if (request.nextUrl.searchParams.size > 0) return json({ message: 'The profile photo request is invalid.' }, 400);

  const endpoint = buildApiUrl(`/profile-photos/${userId.toLowerCase()}/availability`);
  if (!endpoint) return json({ message: 'The profile photo service is unavailable.' }, 503);

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return json({ message: 'The profile photo service is unavailable.' }, 503);
  }
  if (upstream.status === 401) return json({ message: 'Sign in to view profile photos.' }, 401);
  if (!upstream.ok) return json({ message: 'The profile photo could not be checked.' }, 502);

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return json({ message: 'The profile photo service returned an unexpected response.' }, 502);
  }
  const result = readProfilePhotoAvailabilityResponse(payload);
  if (!result) return json({ message: 'The profile photo service returned an unexpected response.' }, 502);
  return json(result, 200);
}
