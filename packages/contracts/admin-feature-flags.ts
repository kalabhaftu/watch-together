export const ADMIN_FEATURE_KEYS = ['room_creation', 'media_uploads'] as const;
export type AdminFeatureKey = typeof ADMIN_FEATURE_KEYS[number];
export type AdminFeatureFlag = { key: AdminFeatureKey; enabled: boolean; revision: number };
export type AdminFeatureFlagList = { items: AdminFeatureFlag[] };
export type AdminFeatureFlagUpdate = { enabled: boolean; expectedRevision: number; reason: string };

export function readAdminFeatureKey(value: unknown): AdminFeatureKey | null {
  return value === 'room_creation' || value === 'media_uploads' ? value : null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function revision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647;
}

export function readAdminFeatureFlag(value: unknown): AdminFeatureFlag | null {
  if (!record(value)) return null;
  const key = readAdminFeatureKey(value.key);
  return key && typeof value.enabled === 'boolean' && revision(value.revision)
    ? { key, enabled: value.enabled, revision: value.revision } : null;
}

export function readAdminFeatureFlagList(value: unknown): AdminFeatureFlagList | null {
  if (!record(value) || !Array.isArray(value.items) || value.items.length !== ADMIN_FEATURE_KEYS.length) return null;
  const items: AdminFeatureFlag[] = [];
  for (const item of value.items) {
    const flag = readAdminFeatureFlag(item);
    if (!flag || items.some((previous) => previous.key === flag.key)) return null;
    items.push(flag);
  }
  return { items };
}

export function readAdminFeatureFlagUpdate(value: unknown): AdminFeatureFlagUpdate | null {
  if (!record(value) || Object.keys(value).length !== 3 || typeof value.enabled !== 'boolean' ||
    !revision(value.expectedRevision) || typeof value.reason !== 'string') return null;
  const reason = value.reason.trim();
  return reason.length >= 8 && reason.length <= 240 && !/[\u0000-\u001f\u007f]/u.test(reason)
    ? { enabled: value.enabled, expectedRevision: value.expectedRevision, reason } : null;
}
