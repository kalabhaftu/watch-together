import { ACCOUNT_EXPORT_MAX_RECORDS, ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION, countAccountExportRecords } from './account-export';
import { readAccountExportV5, type AccountExportV5Response } from './account-export-room-reports';
import { readEscalationNote, type EscalationDecision } from './room-report-escalations';

export type AccountExportReportEscalation =
  | { reportId: string; role: 'escalator'; note: string; createdAt: string }
  | { reportId: string; role: 'reviewer'; status: EscalationDecision; reviewedAt: string };

export type AccountExportV6Response = Omit<AccountExportV5Response, 'formatVersion' | 'rooms'> & {
  formatVersion: 6;
  rooms: AccountExportV5Response['rooms'] & { reportEscalations: AccountExportReportEscalation[] };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

function readEscalation(value: unknown): AccountExportReportEscalation | null {
  if (!isRecord(value) || Object.keys(value).length !== 4 || typeof value.reportId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.reportId)) return null;
  if (value.role === 'escalator' && typeof value.note === 'string' && isDateTime(value.createdAt) &&
    readEscalationNote({ note: value.note }) === value.note) {
    return { reportId: value.reportId, role: 'escalator', note: value.note, createdAt: value.createdAt };
  }
  if (value.role === 'reviewer' && (value.status === 'resolved' || value.status === 'dismissed') && isDateTime(value.reviewedAt)) {
    return { reportId: value.reportId, role: 'reviewer', status: value.status, reviewedAt: value.reviewedAt };
  }
  return null;
}

export function readAccountExportV6(value: unknown): AccountExportV6Response | null {
  if (!isRecord(value) || value.formatVersion !== 6 || !isRecord(value.rooms) || !Array.isArray(value.rooms.reportEscalations) ||
    value.rooms.reportEscalations.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION) return null;
  const escalations = value.rooms.reportEscalations.map(readEscalation);
  if (!escalations.every((item): item is AccountExportReportEscalation => item !== null) ||
    new Set(escalations.map((item) => `${item.reportId.toLowerCase()}:${item.role}`)).size !== escalations.length) return null;
  const { reportEscalations: _escalations, ...rooms } = value.rooms;
  const base = readAccountExportV5({ ...value, formatVersion: 5, rooms });
  if (!base || countAccountExportRecords({ ...base, formatVersion: 2, notifications: { ...base.notifications, records: [] } }) +
    base.notifications.records.length + base.screenings.length + base.social.directMessageReactions.length +
    base.rooms.messageReports.length + escalations.length > ACCOUNT_EXPORT_MAX_RECORDS) return null;
  return { ...base, formatVersion: 6, rooms: { ...base.rooms, reportEscalations: escalations } };
}
