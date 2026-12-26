import {
  readAdminFeatureFlag, readAdminFeatureFlagList, readAdminFeatureFlagUpdate,
  type AdminFeatureFlag, type AdminFeatureFlagUpdate,
} from '../../../../../../packages/contracts/admin-feature-flags';

export class AdminFeatureFlagsError extends Error {
  constructor(public readonly status: number) { super('Feature flag request failed.'); }
}

async function request(path: string, signal: AbortSignal, update?: AdminFeatureFlagUpdate): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 25_000);
  try {
    const response = await fetch(path, {
      method: update ? 'PUT' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
      ...(update ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(update) } : {}),
    });
    if (!response.ok) throw new AdminFeatureFlagsError(response.status);
    return await response.json() as unknown;
  } catch (cause) {
    if (cause instanceof AdminFeatureFlagsError) throw cause;
    throw new AdminFeatureFlagsError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export async function loadAdminFeatureFlags(signal: AbortSignal) {
  const list = readAdminFeatureFlagList(await request('/api/admin/feature-flags', signal));
  if (!list) throw new AdminFeatureFlagsError(502);
  return list;
}

export async function updateAdminFeatureFlag(flag: AdminFeatureFlag, update: AdminFeatureFlagUpdate, signal: AbortSignal) {
  const input = readAdminFeatureFlagUpdate(update);
  if (!input) throw new AdminFeatureFlagsError(400);
  const result = readAdminFeatureFlag(await request(`/api/admin/feature-flags/${flag.key}`, signal, input));
  if (!result || result.key !== flag.key || result.enabled !== input.enabled || result.revision <= input.expectedRevision) {
    throw new AdminFeatureFlagsError(502);
  }
  return result;
}
