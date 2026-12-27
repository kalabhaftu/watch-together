export const ADMIN_AUDIT_ACTIONS = [
  'feature_flag_changed', 'room_suspended', 'room_resumed', 'sessions_revoked',
  'storage_limit_changed', 'browser_termination',
] as const;
export type AdminAuditAction = typeof ADMIN_AUDIT_ACTIONS[number];
export type AdminAuditEntry = {
  id: string;
  action: AdminAuditAction;
  actorId: string | null;
  target: string | null;
  reason: string;
  detail: string;
  occurredAt: string;
};
export type AdminAuditPage = { items: AdminAuditEntry[]; nextCursor: string | null };
export const ADMIN_AUDIT_PAGE_SIZE = 40;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const isAdminAuditAction = (value: unknown): value is AdminAuditAction =>
  typeof value === 'string' && (ADMIN_AUDIT_ACTIONS as readonly string[]).includes(value);
export const isAdminAuditTime = (value: unknown): value is string =>
  typeof value === 'string' && TIME.test(value) && Number.isFinite(Date.parse(value));
export const isAdminAuditId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
export const isAdminAuditCursor = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,256}$/u.test(value);

export function readAdminAuditPage(value: unknown): AdminAuditPage | null {
  if (!record(value) || !Array.isArray(value.items) || value.items.length > ADMIN_AUDIT_PAGE_SIZE ||
    !(value.nextCursor === null || isAdminAuditCursor(value.nextCursor))) return null;
  const items: AdminAuditEntry[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!record(item) || !isAdminAuditId(item.id) || !isAdminAuditAction(item.action) ||
      !(item.actorId === null || isAdminAuditId(item.actorId)) ||
      !(item.target === null || typeof item.target === 'string' && item.target.length <= 80) ||
      typeof item.reason !== 'string' || item.reason.length > 500 ||
      typeof item.detail !== 'string' || item.detail.length > 160 || !isAdminAuditTime(item.occurredAt)) return null;
    const key = item.action + ':' + item.id;
    if (seen.has(key)) return null;
    seen.add(key);
    items.push({ id: item.id, action: item.action, actorId: item.actorId, target: item.target,
      reason: item.reason, detail: item.detail, occurredAt: item.occurredAt });
  }
  return { items, nextCursor: value.nextCursor };
}
