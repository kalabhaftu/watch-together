import { isAdminAuditCursor, readAdminAuditPage } from '../../../../../../packages/contracts/admin-audit';

export class AdminAuditError extends Error {
  constructor(public readonly status: number) { super('Audit history could not be loaded.'); }
}

export async function loadAdminAudit(cursor: string | null, signal: AbortSignal) {
  if (cursor && !isAdminAuditCursor(cursor)) throw new AdminAuditError(400);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 20_000);
  try {
    const response = await fetch('/api/admin/audit' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''), {
      credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
    });
    if (!response.ok) throw new AdminAuditError(response.status);
    const page = readAdminAuditPage(await response.json() as unknown);
    if (!page) throw new AdminAuditError(502);
    return page;
  } catch (error) {
    if (error instanceof AdminAuditError) throw error;
    throw new AdminAuditError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}
