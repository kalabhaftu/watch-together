import {
  ACCOUNT_EXPORT_MAX_RECORDS,
  ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION,
  countAccountExportRecords,
  readAccountExport,
  type AccountExportResponse,
} from './account-export.js';
import { readScreening, type Screening } from './scheduled-screenings.js';

type Notification = AccountExportResponse['notifications']['records'][number];
export type AccountExportScreening = Pick<Screening, 'id' | 'roomId' | 'title' | 'startsAt' | 'status' | 'rsvp'> & {
  ownedRoom: boolean;
};

export type AccountExportV3Response = Omit<AccountExportResponse, 'formatVersion' | 'notifications'> & {
  formatVersion: 3;
  screenings: AccountExportScreening[];
  notifications: Omit<AccountExportResponse['notifications'], 'records'> & {
    records: Array<Omit<Notification, 'kind'> & { kind: Notification['kind'] | 'screening_reminder' }>;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readExportScreening(value: unknown): AccountExportScreening | null {
  if (!isRecord(value) || Object.keys(value).length !== 7 || typeof value.ownedRoom !== 'boolean' ||
      !['id', 'roomId', 'title', 'startsAt', 'status', 'rsvp'].every((key) => Object.hasOwn(value, key))) return null;
  const { ownedRoom, ...fields } = value;
  const screening = readScreening({ ...fields, counts: { going: 0, maybe: 0, declined: 0 } });
  if (!screening || (!ownedRoom && screening.rsvp === null)) return null;
  const { id, roomId, title, startsAt, status, rsvp } = screening;
  return { id, roomId, title, startsAt, status, rsvp, ownedRoom };
}

/** Validate v3 while retaining the v2 validator for all unchanged collections. */
export function readAccountExportV3(value: unknown): AccountExportV3Response | null {
  if (!isRecord(value) || value.formatVersion !== 3 || !Array.isArray(value.screenings) ||
      value.screenings.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION || !isRecord(value.notifications) ||
      !Array.isArray(value.notifications.records)) return null;
  const screenings = value.screenings.map(readExportScreening);
  if (!screenings.every((item): item is AccountExportScreening => item !== null) ||
      new Set(screenings.map((item) => item.id)).size !== screenings.length) return null;
  const { screenings: _screenings, ...base } = value;
  // The legacy validator checks the complete record shape. Only the new kind
  // is mapped for that check, and the original records are retained below.
  const records = value.notifications.records;
  const legacyRecords = records.map((record: unknown) =>
    isRecord(record) && record.kind === 'screening_reminder' ? { ...record, kind: 'room_mention' } : record);
  const validated = readAccountExport({
    ...base,
    formatVersion: 2,
    notifications: { ...value.notifications, records: legacyRecords },
  });
  if (!validated || countAccountExportRecords(validated) + screenings.length > ACCOUNT_EXPORT_MAX_RECORDS) return null;
  return { ...validated, formatVersion: 3, screenings, notifications: value.notifications as AccountExportV3Response['notifications'] };
}
