import {
  readEscalationNote, readEscalationResult,
} from '../../../../../packages/contracts/room-report-escalations';
import { roomRequest, RoomRequestError } from '../room-request';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export async function escalateRoomMessageReport(roomId: string, reportId: string, rawNote: string) {
  const note = readEscalationNote({ note: rawNote });
  if (!UUID.test(roomId) || !UUID.test(reportId) || !note) {
    throw new RoomRequestError('Enter a valid note of up to 500 UTF-8 bytes.', 400);
  }
  const id = reportId.toLowerCase();
  const result = readEscalationResult(await roomRequest(
    `/api/rooms/${roomId.toLowerCase()}/message-reports/${id}/escalate`, 'POST', { note },
  ));
  if (!result || result.reportId !== id) {
    throw new RoomRequestError('The escalation could not be confirmed. Refresh before retrying.', 502);
  }
  return result;
}
