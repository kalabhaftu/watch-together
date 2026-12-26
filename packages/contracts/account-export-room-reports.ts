import { ACCOUNT_EXPORT_MAX_RECORDS, ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION, countAccountExportRecords } from './account-export';
import { readAccountExportV4, type AccountExportV4Response } from './account-export-direct-reactions';
import {
  isRoomMessageReportReason, isRoomMessageReportStatus, readRoomMessageReportRequest,
  type RoomMessageReportReason, type RoomMessageReportStatus,
} from './room-message-reports';

export type AccountExportRoomMessageReport = {
  id: string;
  roomId: string;
  messageId: string;
  reason: RoomMessageReportReason;
  details: string | null;
  status: RoomMessageReportStatus;
  createdAt: string;
  reviewedAt: string | null;
};

export type AccountExportV5Response = Omit<AccountExportV4Response, 'formatVersion' | 'rooms'> & {
  formatVersion: 5;
  rooms: AccountExportV4Response['rooms'] & { messageReports: AccountExportRoomMessageReport[] };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

function readReport(value: unknown): AccountExportRoomMessageReport | null {
  if (!isRecord(value) || Object.keys(value).length !== 8 || !isUuid(value.id) || !isUuid(value.roomId) ||
    !isUuid(value.messageId) || !isRoomMessageReportReason(value.reason) || !isRoomMessageReportStatus(value.status) ||
    !isDateTime(value.createdAt) || (value.reviewedAt !== null && !isDateTime(value.reviewedAt)) ||
    (value.status === 'open' ? value.reviewedAt !== null : value.reviewedAt === null)) return null;
  if (value.details !== null) {
    const input = readRoomMessageReportRequest({ reason: value.reason, details: value.details });
    if (!input || input.details !== value.details) return null;
  }
  return {
    id: value.id, roomId: value.roomId, messageId: value.messageId, reason: value.reason,
    details: value.details as string | null, status: value.status, createdAt: value.createdAt, reviewedAt: value.reviewedAt as string | null,
  };
}

/** Validate v5 while preserving validation of the complete v4 document. */
export function readAccountExportV5(value: unknown): AccountExportV5Response | null {
  if (!isRecord(value) || value.formatVersion !== 5 || !isRecord(value.rooms) ||
    !Array.isArray(value.rooms.messageReports) || value.rooms.messageReports.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION) return null;
  const reports = value.rooms.messageReports.map(readReport);
  if (!reports.every((report): report is AccountExportRoomMessageReport => report !== null) ||
    new Set(reports.map((report) => report.id.toLowerCase())).size !== reports.length ||
    new Set(reports.map((report) => report.messageId.toLowerCase())).size !== reports.length) return null;
  const { messageReports: _reports, ...rooms } = value.rooms;
  const base = readAccountExportV4({ ...value, formatVersion: 4, rooms });
  if (!base || countAccountExportRecords({
    ...base, formatVersion: 2, notifications: { ...base.notifications, records: [] },
  }) + base.notifications.records.length + base.screenings.length + base.social.directMessageReactions.length + reports.length > ACCOUNT_EXPORT_MAX_RECORDS) return null;
  return { ...base, formatVersion: 5, rooms: { ...base.rooms, messageReports: reports } };
}
