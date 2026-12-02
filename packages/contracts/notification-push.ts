export type NotificationPushConfiguration = {
  enabled: boolean;
  applicationServerKey: string | null;
};

export type NotificationPushSubscription = {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
};

export type NotificationPushMutationResult = { saved: true } | { removed: true };
export type NotificationPushRegistrationStatus = { registered: boolean };

export function readNotificationPushConfiguration(value: unknown): NotificationPushConfiguration | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ['enabled', 'applicationServerKey']) || typeof value.enabled !== 'boolean') {
    return null;
  }
  if (value.enabled) {
    return typeof value.applicationServerKey === 'string' && isBase64Url(value.applicationServerKey)
      ? { enabled: true, applicationServerKey: value.applicationServerKey }
      : null;
  }
  return value.applicationServerKey === null
    ? { enabled: false, applicationServerKey: null }
    : null;
}

export function readNotificationPushSubscription(value: unknown): NotificationPushSubscription | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ['endpoint', 'expirationTime', 'keys'])) return null;
  if (typeof value.endpoint !== 'string' || value.endpoint.length > 2_048) return null;

  let endpoint: URL;
  try {
    endpoint = new URL(value.endpoint);
  } catch {
    return null;
  }
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || (endpoint.port && endpoint.port !== '443')) {
    return null;
  }

  const expirationTime = value.expirationTime;
  if (expirationTime !== null && (typeof expirationTime !== 'number' || !Number.isFinite(expirationTime) || expirationTime < 0)) {
    return null;
  }
  if (!isRecord(value.keys) || !hasOnlyKeys(value.keys, ['p256dh', 'auth'])) return null;
  if (!isBase64Url(value.keys.p256dh) || !isBase64Url(value.keys.auth)) return null;

  return {
    endpoint: endpoint.toString(),
    expirationTime,
    keys: { p256dh: value.keys.p256dh, auth: value.keys.auth },
  };
}

export function readNotificationPushMutationResult(
  value: unknown,
  field: 'saved' | 'removed',
): NotificationPushMutationResult | null {
  if (!isRecord(value) || !hasOnlyKeys(value, [field]) || value[field] !== true) return null;
  return field === 'saved' ? { saved: true } : { removed: true };
}

export function readNotificationPushRegistrationStatus(value: unknown): NotificationPushRegistrationStatus | null {
  return isRecord(value) && hasOnlyKeys(value, ['registered']) && typeof value.registered === 'boolean'
    ? { registered: value.registered }
    : null;
}

function isBase64Url(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{16,256}$/.test(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
