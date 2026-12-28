import { readAdminOverviewV2, type AdminOverviewV2 } from '../../../../../packages/contracts/admin-overview';

export type AdminOverviewResult =
  | { kind: 'ready'; overview: AdminOverviewV2 }
  | { kind: 'signed-out' }
  | { kind: 'denied' }
  | { kind: 'unavailable' };

export async function loadAdminOverview(signal: AbortSignal): Promise<AdminOverviewResult> {
  try {
    const response = await fetch('/api/admin/overview/v2', {
      method: 'GET', credentials: 'same-origin', cache: 'no-store', signal,
    });
    if (response.status === 401) return { kind: 'signed-out' };
    if (response.status === 403) return { kind: 'denied' };
    if (!response.ok) return { kind: 'unavailable' };
    const overview = readAdminOverviewV2(await response.json() as unknown);
    return overview ? { kind: 'ready', overview } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}
