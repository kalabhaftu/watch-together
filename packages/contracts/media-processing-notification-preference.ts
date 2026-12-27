export type MediaProcessingNotificationPreference = { enabled: boolean };

export function readMediaProcessingNotificationPreference(value: unknown): MediaProcessingNotificationPreference | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
      Object.keys(value).length !== 1 || !('enabled' in value) || typeof value.enabled !== 'boolean') return null;
  return { enabled: value.enabled };
}
