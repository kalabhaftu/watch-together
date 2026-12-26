import type { NextRequest } from 'next/server';
import {
  readAdminUserList, readAdminUserRevokeInput, readAdminUserRevokeResult, readAdminUserSearch,
} from '../../../../../../../packages/contracts/admin-users';
import { ID_PATTERN } from '../../rooms/room-proxy-utils';
import { readRoomMessageReportJson } from '../../rooms/room-message-report-response';
import { hasUnexpectedBody } from '../../proxy-empty-body';
import {
  buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson, readLimitedJson,
  readSessionCookie, requestOriginMatches,
} from '../../proxy-http';

function failure(status: number) {
  const message = status === 401 ? 'Sign in to manage user sessions.'
    : status === 403 ? 'This session action is restricted.'
      : status === 400 || status === 413 || status === 415 ? 'Invalid user administration request.'
        : status === 404 || status === 409 ? 'The user changed. Refresh the results.'
          : status === 429 ? 'Too many requests. Try again shortly.'
            : 'The request could not be confirmed. Refresh before retrying.';
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503);
}

export async function proxyAdminUsers(request: NextRequest, rawUserId?: string) {
  if (rawUserId !== undefined && !ID_PATTERN.test(rawUserId)) return failure(404);
  const origin = request.headers.get('origin');
  if (rawUserId ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return failure(403);
  const query = request.nextUrl.searchParams;
  const search = rawUserId ? null : readAdminUserSearch(query.get('q'));
  if (rawUserId ? query.size !== 0 : query.size !== 1 || !search) return failure(400);
  const cookie = readSessionCookie(request);
  if (!cookie) return failure(401);
  const userId = rawUserId?.toLowerCase();
  const endpoint = buildApiUrl(userId ? `/admin/users/${userId}/revoke-sessions` : `/admin/users?q=${search}`);
  if (!endpoint) return failure(503);
  let input: ReturnType<typeof readAdminUserRevokeInput> = null;
  if (userId) {
    let body: unknown;
    try { body = await readLimitedJson(request, 2048); }
    catch (error) { return failure(error instanceof ProxyBodyTooLargeError ? 413 : 400); }
    input = readAdminUserRevokeInput(body);
    if (!input) return failure(400);
  } else if (await hasUnexpectedBody(request)) return failure(415);
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (input) headers.set('content-type', 'application/json');
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: userId ? 'POST' : 'GET', headers, ...(input ? { body: JSON.stringify(input) } : {}),
      cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000),
    });
  } catch { return failure(503); }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => undefined);
    return failure(upstream.status);
  }
  const payload = await readRoomMessageReportJson(upstream, 64 * 1024);
  if (userId) {
    const result = readAdminUserRevokeResult(payload);
    return result?.userId === userId ? proxyJson(result) : failure(503);
  }
  const list = readAdminUserList(payload);
  return list && list.items.every((item) => item.username.startsWith(search!)) ? proxyJson(list) : failure(503);
}
