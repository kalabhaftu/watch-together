import {
  readAdminStorageLimit, readAdminStorageLimitUpdate, type AdminStorageLimitUpdate,
} from '../../../../../../packages/contracts/admin-storage-limit';

export class AdminStorageLimitError extends Error {
  constructor(public readonly status: number) {
    super('The storage limit request could not be confirmed.');
  }
}

async function request(signal: AbortSignal, update?: AdminStorageLimitUpdate) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 25_000);
  try {
    const response = await fetch('/api/admin/storage-limit', {
      method: update ? 'PUT' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
      ...(update ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(update) } : {}),
    });
    if (!response.ok) throw new AdminStorageLimitError(response.status);
    const limit = readAdminStorageLimit(await response.json() as unknown);
    if (!limit || (update && (limit.configuredLimitBytes !== update.limitBytes || limit.revision <= update.expectedRevision))) {
      throw new AdminStorageLimitError(502);
    }
    return limit;
  } catch (cause) {
    if (cause instanceof AdminStorageLimitError) throw cause;
    throw new AdminStorageLimitError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export function loadAdminStorageLimit(signal: AbortSignal) {
  return request(signal);
}

export function updateAdminStorageLimit(input: AdminStorageLimitUpdate, signal: AbortSignal) {
  const update = readAdminStorageLimitUpdate(input);
  if (!update) throw new AdminStorageLimitError(400);
  return request(signal, update);
}
