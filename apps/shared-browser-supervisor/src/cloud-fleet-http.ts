export type CloudObject = Record<string, unknown>;
export function cloudObject(value: unknown): CloudObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid cloud provider response.');
  return value as CloudObject;
}
export function cloudId(value: unknown): string {
  const id = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof id !== 'string' || !/^(?:\d{1,20}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/iu.test(id)) {
    throw new Error('Invalid cloud VM identifier.');
  }
  return id;
}
export function managedCloudName(value: unknown, fleetId: string): string {
  if (typeof value !== 'string' || !new RegExp('^watch-sb-' + fleetId + '-[0-9a-f]{32}$', 'u').test(value)) {
    throw new Error('Cloud VM does not belong to this fleet.');
  }
  return value;
}
export function fleetTag(fleetId: string): string { return 'watch-sb-' + fleetId; }
export function numericImage(value: string): string | number {
  if (!/^\d+$/u.test(value)) return value;
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('Invalid cloud image identifier.');
  return number;
}
export class CloudHttpError extends Error {
  constructor(readonly status: number) { super('Cloud provider request failed (' + status + ').'); }
}
/** Origins are fixed by the adapters. Never follow redirects with credentials. */
export async function cloudRequest(url: string, auth: Record<string, string>, method: string, body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method, headers: { ...auth, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), redirect: 'error', signal: AbortSignal.timeout(15_000),
    });
  } catch { throw new Error('Cloud provider request could not be completed.'); }
  if (!response.ok) throw new CloudHttpError(response.status);
  if (method === 'DELETE' || response.status === 204) return null;
  try { return await response.json(); } catch { throw new Error('Invalid cloud provider response.'); }
}
export function cloudList(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Invalid cloud provider list.');
  return value;
}
