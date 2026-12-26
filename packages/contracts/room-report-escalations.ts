import { isRoomMessageReportReason, type RoomMessageReportReason } from './room-message-reports';

export type EscalationDecision = 'resolved' | 'dismissed';
export type EscalationStatus = 'open' | EscalationDecision;
export type ReportEscalationResult = { reportId: string; status: EscalationStatus };
export type ReportEscalation = {
  reportId: string;
  roomId: string;
  reason: RoomMessageReportReason;
  note: string;
  createdAt: string;
};
export type ReportEscalationPage = { items: ReportEscalation[]; nextCursor: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readEscalationNote(value: unknown): string | null {
  if (!record(value) || Object.keys(value).length !== 1 || typeof value.note !== 'string') return null;
  const note = value.note.replace(/\r\n/g, '\n').trim();
  return note && !/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u.test(note) &&
    new TextEncoder().encode(note).length <= 500 ? note : null;
}

export function readEscalationDecision(value: unknown): EscalationDecision | null {
  if (!record(value) || Object.keys(value).length !== 1) return null;
  return value.status === 'resolved' || value.status === 'dismissed' ? value.status : null;
}

export function readEscalationResult(value: unknown): ReportEscalationResult | null {
  if (!record(value) || Object.keys(value).length !== 2 || typeof value.reportId !== 'string' || !UUID.test(value.reportId) ||
    !(value.status === 'open' || value.status === 'resolved' || value.status === 'dismissed')) return null;
  return { reportId: value.reportId, status: value.status };
}

export function readEscalationPage(value: unknown): ReportEscalationPage | null {
  if (!record(value) || Object.keys(value).length !== 2 || !Array.isArray(value.items) || value.items.length > 50 ||
    !(value.nextCursor === null || (typeof value.nextCursor === 'string' && UUID.test(value.nextCursor)))) return null;
  const items: ReportEscalation[] = [];
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!record(item) || Object.keys(item).length !== 5 || typeof item.reportId !== 'string' || !UUID.test(item.reportId) ||
      typeof item.roomId !== 'string' || !UUID.test(item.roomId) || !isRoomMessageReportReason(item.reason) ||
      typeof item.createdAt !== 'string' || seen.has(item.reportId)) return null;
    const note = readEscalationNote({ note: item.note });
    const date = new Date(item.createdAt);
    if (!note || note !== item.note || !Number.isFinite(date.getTime()) || date.toISOString() !== item.createdAt) return null;
    seen.add(item.reportId);
    items.push({ reportId: item.reportId, roomId: item.roomId, reason: item.reason, note, createdAt: item.createdAt });
  }
  if (value.nextCursor !== null && value.nextCursor !== items.at(-1)?.reportId) return null;
  return { items, nextCursor: value.nextCursor };
}
