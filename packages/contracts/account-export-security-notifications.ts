import { readAccountExportV8, type AccountExportV8Response } from './account-export-media-notifications';

type PreviousNotification = AccountExportV8Response['notifications']['records'][number];
export type AccountExportV9Response = Omit<AccountExportV8Response, 'formatVersion' | 'notifications'> & {
  formatVersion: 9;
  notifications: Omit<AccountExportV8Response['notifications'], 'records'> & {
    accountSecurityEnabled: boolean;
    records: Array<PreviousNotification | (Omit<PreviousNotification, 'kind'> & {
      kind: 'account_password_changed' | 'account_email_changed';
    })>;
  };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readAccountExportV9(value: unknown): AccountExportV9Response | null {
  if (!record(value) || value.formatVersion !== 9 || !record(value.notifications) ||
      Object.keys(value.notifications).length !== 4 || typeof value.notifications.accountSecurityEnabled !== 'boolean' ||
      !Array.isArray(value.notifications.records)) return null;
  const { accountSecurityEnabled, ...notifications } = value.notifications;
  const records = value.notifications.records;
  const legacyRecords = records.map((item: unknown) => record(item) &&
    (item.kind === 'account_password_changed' || item.kind === 'account_email_changed')
    ? { ...item, kind: 'direct_message' } : item);
  const base = readAccountExportV8({ ...value, formatVersion: 8, notifications: { ...notifications, records: legacyRecords } });
  if (!base) return null;
  return { ...base, formatVersion: 9, notifications: {
    ...base.notifications, accountSecurityEnabled,
    records: records as AccountExportV9Response['notifications']['records'],
  } };
}
