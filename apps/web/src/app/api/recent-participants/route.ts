import { NextRequest } from 'next/server';
import { readRecentParticipantsResponse } from '../../../../../../packages/contracts/recent-participants';
import { buildApiUrl, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  if (request.nextUrl.search || request.headers.get('sec-fetch-site') === 'cross-site' ||
    (request.headers.has('origin') && !requestOriginMatches(request))) {
    return proxyJson({ message: 'Request is not allowed.' }, 403);
  }
  const cookie = readSessionCookie(request);
  if (!cookie) return proxyJson({ message: 'Sign in to see recent participants.' }, 401);
  const endpoint = buildApiUrl('/social/recent-participants');
  if (!endpoint) return proxyJson({ message: 'Recent participants are unavailable.' }, 503);
  try {
    const response = await fetch(endpoint, {
      headers: { accept: 'application/json', cookie }, cache: 'no-store',
      redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const status = response.status === 401 ? 401 : response.status === 429 ? 429 : 503;
      return proxyJson({ message: status === 401 ? 'Sign in to see recent participants.' : 'Recent participants are unavailable.' }, status);
    }
    const data = readRecentParticipantsResponse(await readLimitedJson(response, 65_536));
    return data ? proxyJson(data) : proxyJson({ message: 'Recent participants are unavailable.' }, 502);
  } catch {
    return proxyJson({ message: 'Recent participants are unavailable.' }, 503);
  }
}
