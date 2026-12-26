import { isRoomMessageReportReason, readRoomMessageReportRequest, type RoomMessageReportReason } from './room-message-reports';

export type RoomMessageReportDecision = 'resolved' | 'dismissed';

export type RoomMessageReportReview = {
  id: string;
  messageId: string;
  messagePreview: string | null;
  reason: RoomMessageReportReason;
  details: string | null;
  createdAt: string;
};

export type RoomMessageReportReviewPage = {
  reports: RoomMessageReportReview[];
  nextCursor: string | null;
};

export type RoomMessageReportReviewResult = {
  id: string;
  status: RoomMessageReportDecision;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomMessageReportDecision(value: unknown): RoomMessageReportDecision | null {
  if (!record(value) || Object.keys(value).length !== 1) return null;
  return value.status === 'resolved' || value.status === 'dismissed' ? value.status : null;
}

export function readRoomMessageReportReviewResult(value: unknown): RoomMessageReportReviewResult | null {
  if (!record(value) || Object.keys(value).length !== 2 || typeof value.id !== 'string' || !UUID.test(value.id)) return null;
  const status = readRoomMessageReportDecision({ status: value.status });
  return status ? { id: value.id.toLowerCase(), status } : null;
}

export function readRoomMessageReportReviewPage(value: unknown): RoomMessageReportReviewPage | null {
  if (!record(value) || Object.keys(value).length !== 2 || !Array.isArray(value.reports) || value.reports.length > 50 ||
    !(value.nextCursor === null || (typeof value.nextCursor === 'string' && UUID.test(value.nextCursor)))) return null;
  const reports: RoomMessageReportReview[] = [];
  const seen = new Set<string>();
  for (const entry of value.reports) {
    if (!record(entry) || Object.keys(entry).length !== 6 || typeof entry.id !== 'string' || !UUID.test(entry.id) ||
      typeof entry.messageId !== 'string' || !UUID.test(entry.messageId) || !isRoomMessageReportReason(entry.reason) ||
      !(entry.messagePreview === null || (typeof entry.messagePreview === 'string' && !entry.messagePreview.includes('\0') && Array.from(entry.messagePreview).length <= 500)) ||
      !(entry.details === null || typeof entry.details === 'string') || typeof entry.createdAt !== 'string') return null;
    const input = readRoomMessageReportRequest({ reason: entry.reason, ...(entry.details === null ? {} : { details: entry.details }) });
    const date = new Date(entry.createdAt);
    if (!input || (input.details ?? null) !== entry.details || !Number.isFinite(date.getTime()) || date.toISOString() !== entry.createdAt || seen.has(entry.id)) return null;
    seen.add(entry.id);
    reports.push({ id: entry.id, messageId: entry.messageId, messagePreview: entry.messagePreview, reason: input.reason, details: input.details ?? null, createdAt: entry.createdAt });
  }
  return { reports, nextCursor: value.nextCursor };
}
