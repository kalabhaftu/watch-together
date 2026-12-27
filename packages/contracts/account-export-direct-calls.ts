import { ACCOUNT_EXPORT_MAX_RECORDS, ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION, countAccountExportRecords } from './account-export';
import { readAccountExportV6, type AccountExportV6Response } from './account-export-report-escalations';
import { readDirectCall, type DirectCall } from './direct-calls';

type ExportNotification = AccountExportV6Response['notifications']['records'][number];
export type AccountExportV7Response = Omit<AccountExportV6Response, 'formatVersion' | 'social' | 'notifications'> & {
  formatVersion: 7;
  social: AccountExportV6Response['social'] & { directCalls: DirectCall[] };
  notifications: Omit<AccountExportV6Response['notifications'], 'records'> & {
    records: Array<Omit<ExportNotification, 'kind'> & { kind: ExportNotification['kind'] | 'missed_call' }>;
  };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readExportCall(value: unknown): DirectCall | null {
  if (!record(value) || Object.keys(value).length !== 10) return null;
  const call = readDirectCall(value);
  if (!call || call.callerId === call.calleeId) return null;
  const dates = [call.createdAt, call.acceptedAt, call.endedAt, call.expiresAt];
  if (dates.some((date) => date !== null && (date.length !== 24 || new Date(date).toISOString() !== date))) return null;
  return call;
}

/** Validate the new collections while retaining the complete v6 validation for unchanged data. */
export function readAccountExportV7(value: unknown): AccountExportV7Response | null {
  if (!record(value) || value.formatVersion !== 7 || !record(value.social) ||
      !Array.isArray(value.social.directCalls) || value.social.directCalls.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION ||
      !record(value.notifications) || !Array.isArray(value.notifications.records) ||
      value.notifications.records.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION) return null;
  const calls = value.social.directCalls.map(readExportCall);
  if (!calls.every((call): call is DirectCall => call !== null) ||
      new Set(calls.map((call) => call.id.toLowerCase())).size !== calls.length) return null;
  const { directCalls: _calls, ...social } = value.social;
  const records = value.notifications.records;
  const legacyRecords = records.map((item: unknown) =>
    record(item) && item.kind === 'missed_call' ? { ...item, kind: 'direct_message' } : item);
  const base = readAccountExportV6({
    ...value, formatVersion: 6, social, notifications: { ...value.notifications, records: legacyRecords },
  });
  if (!base || countAccountExportRecords({ ...base, formatVersion: 2, notifications: { ...base.notifications, records: [] } }) +
      base.notifications.records.length + base.screenings.length + base.social.directMessageReactions.length +
      base.rooms.messageReports.length + base.rooms.reportEscalations.length + calls.length > ACCOUNT_EXPORT_MAX_RECORDS) return null;
  return {
    ...base, formatVersion: 7, social: { ...base.social, directCalls: calls },
    notifications: value.notifications as AccountExportV7Response['notifications'],
  };
}
