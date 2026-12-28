export type UnifiedNotificationPreferences = {
  friendRequests: boolean;
  directMessages: boolean;
  roomMentions: boolean;
  roomInvitations: boolean;
  mediaProcessing: boolean;
  accountSecurity: boolean;
};

const keys = ['friendRequests', 'directMessages', 'roomMentions', 'roomInvitations', 'mediaProcessing', 'accountSecurity'] as const;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readUnifiedNotificationPreferences(value: unknown): UnifiedNotificationPreferences | null {
  if (!record(value) || Object.keys(value).length !== 1 || !record(value.preferences)) return null;
  const preferences = value.preferences;
  if (Object.keys(preferences).length !== keys.length || !keys.every((key) => typeof preferences[key] === 'boolean')) return null;
  return preferences as UnifiedNotificationPreferences;
}

export function readUnifiedNotificationPreferencesPatch(value: unknown): Partial<UnifiedNotificationPreferences> | null {
  if (!record(value)) return null;
  const fields = Object.keys(value);
  if (!fields.length || fields.some((key) => !keys.includes(key as typeof keys[number]) || typeof value[key] !== 'boolean')) return null;
  return value as Partial<UnifiedNotificationPreferences>;
}
