import { readAccountExportV7, type AccountExportV7Response } from './account-export-direct-calls';

type PreviousNotification = AccountExportV7Response['notifications']['records'][number];
export type AccountExportV8Response = Omit<AccountExportV7Response, 'formatVersion' | 'notifications'> & {
  formatVersion: 8;
  notifications: Omit<AccountExportV7Response['notifications'], 'records'> & {
    mediaProcessingEnabled: boolean;
    records: Array<PreviousNotification | (Omit<PreviousNotification, 'kind'> & { kind: 'media_processing_complete' })>;
  };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readAccountExportV8(value: unknown): AccountExportV8Response | null {
  if (!record(value) || value.formatVersion !== 8 || !record(value.notifications) ||
      Object.keys(value.notifications).length !== 3 || typeof value.notifications.mediaProcessingEnabled !== 'boolean' ||
      !Array.isArray(value.notifications.records)) return null;
  const { mediaProcessingEnabled, ...notifications } = value.notifications;
  const records = value.notifications.records;
  const legacyRecords = records.map((item: unknown) =>
    record(item) && item.kind === 'media_processing_complete' ? { ...item, kind: 'direct_message' } : item);
  const base = readAccountExportV7({ ...value, formatVersion: 7, notifications: { ...notifications, records: legacyRecords } });
  if (!base) return null;
  return { ...base, formatVersion: 8, notifications: {
    ...base.notifications, mediaProcessingEnabled,
    records: records as AccountExportV8Response['notifications']['records'],
  } };
}
