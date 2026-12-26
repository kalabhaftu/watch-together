export type AdminUser = {
  userId: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  createdAt: string;
  activeSessions: number;
};
export type AdminUserList = { items: AdminUser[] };
export type AdminUserRevokeResult = { userId: string; revokedSessions: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function readAdminUserSearch(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z0-9_]{3,24}$/u.test(value) ? value : null;
}

export function readAdminUserRevokeInput(value: unknown): { reason: string } | null {
  if (!record(value) || Object.keys(value).length !== 1 || typeof value.reason !== 'string') return null;
  const reason = value.reason.trim();
  return reason.length >= 8 && reason.length <= 240 && !/[\u0000-\u001f\u007f]/u.test(reason) ? { reason } : null;
}

export function readAdminUserList(value: unknown): AdminUserList | null {
  if (!record(value) || !Array.isArray(value.items) || value.items.length > 50) return null;
  const items: AdminUser[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!record(item) || typeof item.userId !== 'string' || !UUID.test(item.userId) ||
      !readAdminUserSearch(item.username) || typeof item.username !== 'string' ||
      typeof item.displayName !== 'string' || !item.displayName.trim() || item.displayName.length > 50 ||
      typeof item.isGuest !== 'boolean' || typeof item.createdAt !== 'string' || item.createdAt.length > 40 ||
      !Number.isFinite(Date.parse(item.createdAt)) || !count(item.activeSessions)) return null;
    const userId = item.userId.toLowerCase();
    if (seen.has(userId)) return null;
    seen.add(userId);
    items.push({ userId, username: item.username, displayName: item.displayName, isGuest: item.isGuest,
      createdAt: item.createdAt, activeSessions: item.activeSessions });
  }
  return { items };
}

export function readAdminUserRevokeResult(value: unknown): AdminUserRevokeResult | null {
  return record(value) && typeof value.userId === 'string' && UUID.test(value.userId) && count(value.revokedSessions)
    ? { userId: value.userId.toLowerCase(), revokedSessions: value.revokedSessions } : null;
}
