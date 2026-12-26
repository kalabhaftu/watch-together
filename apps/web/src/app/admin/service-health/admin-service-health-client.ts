import { readAdminServiceHealth } from '../../../../../../packages/contracts/admin-service-health';

export class AdminServiceHealthError extends Error {
  constructor(public readonly status: number) {
    super('Service health could not be loaded.');
  }
}

export async function loadAdminServiceHealth(signal: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 20_000);
  try {
    const response = await fetch('/api/admin/service-health', {
      method: 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
    });
    if (!response.ok) throw new AdminServiceHealthError(response.status);
    const health = readAdminServiceHealth(await response.json() as unknown);
    if (!health) throw new AdminServiceHealthError(502);
    return health;
  } catch (cause) {
    if (cause instanceof AdminServiceHealthError) throw cause;
    throw new AdminServiceHealthError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}
