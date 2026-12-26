import {
  readRoomMessageReportDecision, readRoomMessageReportReviewPage, readRoomMessageReportReviewResult,
  type RoomMessageReportDecision, type RoomMessageReportReviewPage,
} from '../../../../../packages/contracts/room-message-report-review';
import { roomRequest, RoomRequestError } from '../room-request';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function path(roomId: string): string {
  if (!UUID.test(roomId)) throw new RoomRequestError('Choose a valid room.', 400);
  return `/api/rooms/${roomId.toLowerCase()}/message-reports`;
}

export async function loadRoomMessageReportReviews(roomId: string, cursor: string | null): Promise<RoomMessageReportReviewPage> {
  if (cursor !== null && !UUID.test(cursor)) throw new RoomRequestError('Invalid report cursor.', 400);
  const query = new URLSearchParams({ limit: '25', ...(cursor ? { cursor } : {}) });
  const page = readRoomMessageReportReviewPage(await roomRequest(`${path(roomId)}?${query}`, 'GET'));
  if (!page || page.reports.length > 25 || (page.nextCursor && page.nextCursor !== page.reports.at(-1)?.id)) {
    throw new RoomRequestError('The report service returned an unexpected response.', 502);
  }
  return page;
}

export async function decideRoomMessageReport(roomId: string, reportId: string, status: RoomMessageReportDecision) {
  const decision = readRoomMessageReportDecision({ status });
  if (!UUID.test(reportId) || !decision) throw new RoomRequestError('Choose a valid report and decision.', 400);
  const result = readRoomMessageReportReviewResult(await roomRequest(`${path(roomId)}/${reportId.toLowerCase()}`, 'PATCH', { status: decision }));
  if (!result || result.id !== reportId.toLowerCase() || result.status !== decision) {
    throw new RoomRequestError('The decision could not be confirmed. Refresh the list.', 502);
  }
  return result;
}
