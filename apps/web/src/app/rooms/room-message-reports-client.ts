import {
  readRoomMessageReportRequest, readRoomMessageReportResponse,
  type RoomMessageReportRequest, type RoomMessageReportResponse,
} from '../../../../../packages/contracts/room-message-reports';
import { roomRequest, RoomRequestError } from '../room-request';

export async function reportRoomMessage(
  roomId: string, messageId: string, input: RoomMessageReportRequest,
): Promise<RoomMessageReportResponse> {
  const body = readRoomMessageReportRequest(input);
  if (!body) throw new RoomRequestError('Check the report details and try again.', 400);
  const payload = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/reports`, 'POST', body,
  );
  const result = readRoomMessageReportResponse(payload);
  if (!result) throw new RoomRequestError('The report could not be confirmed. You can safely try again.', 502);
  return result;
}
