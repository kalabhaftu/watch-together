export type AdminBrowserSession = {
  sessionId: string;
  roomId: string;
  status: 'starting' | 'running' | 'stopping';
  startedAt: string | null;
  expiresAt: string;
};

export type AdminBrowserSessionList = { items: AdminBrowserSession[] };
export type AdminBrowserTerminationResult = { sessionId: string; status: 'ended' };
export type AdminBrowserTerminationInput = { reason: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function uuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

export function readAdminBrowserTerminationInput(value: unknown): AdminBrowserTerminationInput | null {
  if (!record(value) || Object.keys(value).length !== 1 || typeof value.reason !== 'string') return null;
  const reason = value.reason.trim();
  return reason.length >= 8 && reason.length <= 240 && !/[\u0000-\u001f\u007f]/u.test(reason) ? { reason } : null;
}

export function readAdminBrowserSessionList(value: unknown): AdminBrowserSessionList | null {
  if (!record(value) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const items: AdminBrowserSession[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!record(item) || !uuid(item.sessionId) || !uuid(item.roomId) ||
      (item.status !== 'starting' && item.status !== 'running' && item.status !== 'stopping') ||
      (item.startedAt !== null && !timestamp(item.startedAt)) || !timestamp(item.expiresAt)) return null;
    const sessionId = item.sessionId.toLowerCase();
    if (seen.has(sessionId)) return null;
    seen.add(sessionId);
    items.push({ sessionId, roomId: item.roomId.toLowerCase(), status: item.status,
      startedAt: item.startedAt, expiresAt: item.expiresAt });
  }
  return { items };
}

export function readAdminBrowserTerminationResult(value: unknown): AdminBrowserTerminationResult | null {
  return record(value) && uuid(value.sessionId) && value.status === 'ended'
    ? { sessionId: value.sessionId.toLowerCase(), status: 'ended' } : null;
}
