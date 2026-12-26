import {
  readAdminBrowserSessionList,
  readAdminBrowserTerminationInput,
  readAdminBrowserTerminationResult,
} from '../../../../../../packages/contracts/admin-shared-browser';

export class AdminBrowserRequestError extends Error {
  constructor(public readonly status: number) {
    super(status === 401 ? 'Sign in to manage shared-browser sessions.'
      : status === 403 ? 'Shared-browser administration is restricted.'
        : status === 404 || status === 409 ? 'The session changed. Refresh the list.'
          : status === 400 || status === 413 ? 'Check the termination reason.'
            : 'The request could not be confirmed. Refresh the list before retrying.');
  }
}

async function request(path: string, signal: AbortSignal, body?: { reason: string }): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 50_000);
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new AdminBrowserRequestError(response.status);
    return await response.json() as unknown;
  } catch (cause) {
    if (cause instanceof AdminBrowserRequestError) throw cause;
    throw new AdminBrowserRequestError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export async function loadAdminBrowserSessions(signal: AbortSignal) {
  const list = readAdminBrowserSessionList(await request('/api/admin/shared-browser-sessions', signal));
  if (!list) throw new AdminBrowserRequestError(502);
  return list;
}

export async function terminateAdminBrowserSession(sessionId: string, reason: string, signal: AbortSignal) {
  const input = readAdminBrowserTerminationInput({ reason });
  if (!input || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(sessionId)) {
    throw new AdminBrowserRequestError(400);
  }
  const id = sessionId.toLowerCase();
  const result = readAdminBrowserTerminationResult(await request(
    `/api/admin/shared-browser-sessions/${id}/terminate`, signal, input,
  ));
  if (!result || result.sessionId !== id) throw new AdminBrowserRequestError(502);
  return result;
}
