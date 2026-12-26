export type AdminStorageLimit = {
  configuredLimitBytes: number | null;
  effectiveLimitBytes: number | null;
  maximumLimitBytes: number | null;
  revision: number;
};

export type AdminStorageLimitUpdate = {
  limitBytes: number | null;
  expectedRevision: number;
  reason: string;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function limit(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
}

function revision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647;
}

export function readAdminStorageLimit(value: unknown): AdminStorageLimit | null {
  if (!record(value) || !limit(value.configuredLimitBytes) || !limit(value.effectiveLimitBytes) ||
    !limit(value.maximumLimitBytes) || value.maximumLimitBytes === 0 || !revision(value.revision)) return null;
  return { configuredLimitBytes: value.configuredLimitBytes, effectiveLimitBytes: value.effectiveLimitBytes,
    maximumLimitBytes: value.maximumLimitBytes, revision: value.revision };
}

export function readAdminStorageLimitUpdate(value: unknown): AdminStorageLimitUpdate | null {
  if (!record(value) || Object.keys(value).length !== 3 || !limit(value.limitBytes) ||
    !revision(value.expectedRevision) || typeof value.reason !== 'string') return null;
  const reason = value.reason.trim();
  if (reason.length < 8 || reason.length > 240 || /[\u0000-\u001f\u007f]/u.test(reason)) return null;
  return { limitBytes: value.limitBytes, expectedRevision: value.expectedRevision, reason };
}
