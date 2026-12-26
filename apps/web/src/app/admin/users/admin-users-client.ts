import {
  readAdminUserList, readAdminUserRevokeInput, readAdminUserRevokeResult, readAdminUserSearch,
} from '../../../../../../packages/contracts/admin-users';

export class AdminUsersError extends Error {
  constructor(public readonly status: number) { super('User administration request failed.'); }
}

async function request(path: string, signal: AbortSignal, body?: { reason: string }): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 25_000);
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new AdminUsersError(response.status);
    return await response.json() as unknown;
  } catch (cause) {
    if (cause instanceof AdminUsersError) throw cause;
    throw new AdminUsersError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export async function searchAdminUsers(query: string, signal: AbortSignal) {
  if (!readAdminUserSearch(query)) throw new AdminUsersError(400);
  const list = readAdminUserList(await request(`/api/admin/users?q=${query}`, signal));
  if (!list || !list.items.every((item) => item.username.startsWith(query))) throw new AdminUsersError(502);
  return list;
}

export async function revokeAdminUserSessions(userId: string, reason: string, signal: AbortSignal) {
  const input = readAdminUserRevokeInput({ reason });
  if (!input || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(userId)) {
    throw new AdminUsersError(400);
  }
  const result = readAdminUserRevokeResult(await request(`/api/admin/users/${userId}/revoke-sessions`, signal, input));
  if (!result || result.userId !== userId.toLowerCase()) throw new AdminUsersError(502);
  return result;
}
