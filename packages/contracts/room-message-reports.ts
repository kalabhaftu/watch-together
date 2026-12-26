export const ROOM_MESSAGE_REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'other'] as const;
export const ROOM_MESSAGE_REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export const ROOM_MESSAGE_REPORT_DETAILS_MAX_BYTES = 500;

export type RoomMessageReportReason = typeof ROOM_MESSAGE_REPORT_REASONS[number];
export type RoomMessageReportStatus = typeof ROOM_MESSAGE_REPORT_STATUSES[number];
export type RoomMessageReportRequest = { reason: RoomMessageReportReason; details?: string };
export type RoomMessageReportResponse = { id: string; status: RoomMessageReportStatus };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isRoomMessageReportReason(value: unknown): value is RoomMessageReportReason {
  return typeof value === 'string' && (ROOM_MESSAGE_REPORT_REASONS as readonly string[]).includes(value);
}

export function isRoomMessageReportStatus(value: unknown): value is RoomMessageReportStatus {
  return typeof value === 'string' && (ROOM_MESSAGE_REPORT_STATUSES as readonly string[]).includes(value);
}

export function readRoomMessageReportRequest(value: unknown): RoomMessageReportRequest | null {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== 'reason' && key !== 'details') ||
    !isRoomMessageReportReason(value.reason)) return null;
  if (value.details === undefined) return { reason: value.reason };
  if (typeof value.details !== 'string') return null;
  const details = value.details.replace(/\r\n/g, '\n').trim();
  // Permit line breaks in plain text, while excluding other control characters.
  if (/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u.test(details) ||
    new TextEncoder().encode(details).length > ROOM_MESSAGE_REPORT_DETAILS_MAX_BYTES) return null;
  return details ? { reason: value.reason, details } : { reason: value.reason };
}

export function readRoomMessageReportResponse(value: unknown): RoomMessageReportResponse | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 || typeof value.id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.id) ||
    !isRoomMessageReportStatus(value.status)) return null;
  return { id: value.id, status: value.status };
}
