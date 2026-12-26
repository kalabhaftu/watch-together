import {
  readEscalationDecision, readEscalationPage, readEscalationResult, type EscalationDecision,
} from '../../../../../../packages/contracts/room-report-escalations';
import { roomRequest, RoomRequestError } from '../../room-request';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export async function loadReportEscalations(cursor: string | null) {
  if (cursor && !UUID.test(cursor)) throw new RoomRequestError('Invalid cursor.', 400);
  const query = new URLSearchParams({ limit: '25', ...(cursor ? { cursor } : {}) });
  const page = readEscalationPage(await roomRequest(`/api/admin/report-escalations?${query}`, 'GET'));
  if (!page || page.items.length > 25 || (cursor && page.nextCursor === cursor)) {
    throw new RoomRequestError('The platform report list returned an unexpected response.', 502);
  }
  return page;
}

export async function decideReportEscalation(reportId: string, status: EscalationDecision) {
  const decision = readEscalationDecision({ status });
  if (!UUID.test(reportId) || !decision) throw new RoomRequestError('Invalid decision.', 400);
  const id = reportId.toLowerCase();
  const result = readEscalationResult(await roomRequest(
    `/api/admin/report-escalations/${id}`, 'PATCH', { status: decision },
  ));
  if (!result || result.reportId !== id || result.status !== decision) {
    throw new RoomRequestError('The decision could not be confirmed. Refresh the list.', 502);
  }
  return result;
}
