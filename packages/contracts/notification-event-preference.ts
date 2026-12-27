export type NotificationEventPreference = { enabled: boolean };

export function readNotificationEventPreference(value: unknown): NotificationEventPreference | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
      Object.keys(value).length !== 1 || !('enabled' in value) || typeof value.enabled !== 'boolean') return null;
  return { enabled: value.enabled };
}
