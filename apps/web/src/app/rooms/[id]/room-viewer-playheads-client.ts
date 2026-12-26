import {
  readRoomViewerPlayheadInput, readRoomViewerPlayheads,
  type RoomViewerPlayheadInput, type RoomViewerPlayheads,
} from '../../../../../../packages/contracts/room-viewer-playheads';
import { roomRequest, RoomRequestError } from '../../room-request';

function pathFor(roomId: string) {
  return `/api/rooms/${encodeURIComponent(roomId.toLowerCase())}/viewer-playheads`;
}

export async function readOrPublishRoomViewerPlayheads(
  roomId: string, report: RoomViewerPlayheadInput | null,
): Promise<RoomViewerPlayheads> {
  if (report && !readRoomViewerPlayheadInput(report)) throw new RoomRequestError('Invalid playhead.', 400);
  const value = await roomRequest(pathFor(roomId), report ? 'PUT' : 'GET', report ?? undefined);
  const result = readRoomViewerPlayheads(value, roomId.toLowerCase());
  if (!result || (report && result.revision !== report.revision)) {
    throw new RoomRequestError('Unexpected playhead response.', 502);
  }
  return result;
}

export async function clearRoomViewerPlayhead(roomId: string): Promise<void> {
  const response = await fetch(pathFor(roomId), {
    method: 'DELETE', credentials: 'same-origin', cache: 'no-store', keepalive: true,
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 204) throw new RoomRequestError('Could not clear playhead.', response.status);
}
