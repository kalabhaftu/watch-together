import {
  isScreeningId,
  readCreateScreeningRequest,
  readScreeningResponse,
  readScreeningRsvpRequest,
  readScreeningsResponse,
  type CreateScreeningRequest,
  type Screening,
  type ScreeningRsvp,
} from '../../../../../packages/contracts/scheduled-screenings';
import { roomRequest, RoomRequestError } from '../room-request';

function screeningPath(roomId: string, screeningId?: string): string {
  if (!isScreeningId(roomId) || (screeningId !== undefined && !isScreeningId(screeningId))) {
    throw new RoomRequestError('Choose a valid room and screening.', 400);
  }
  const path = `/api/rooms/${roomId.toLowerCase()}/screenings`;
  return screeningId === undefined ? path : `${path}/${screeningId.toLowerCase()}`;
}

function unexpectedResponse(): RoomRequestError {
  return new RoomRequestError('The screenings service returned an unexpected response.', 502);
}

function boundScreening(value: unknown, roomId: string, screeningId?: string): Screening {
  const parsed = readScreeningResponse(value);
  if (!parsed || parsed.screening.roomId !== roomId.toLowerCase() ||
      (screeningId !== undefined && parsed.screening.id !== screeningId.toLowerCase())) {
    throw unexpectedResponse();
  }
  return parsed.screening;
}

export async function loadRoomScreenings(roomId: string): Promise<Screening[]> {
  const payload = await roomRequest(screeningPath(roomId), 'GET');
  const parsed = readScreeningsResponse(payload);
  if (!parsed || parsed.screenings.some((screening) => screening.roomId !== roomId.toLowerCase()) ||
      new Set(parsed.screenings.map((screening) => screening.id)).size !== parsed.screenings.length) {
    throw unexpectedResponse();
  }
  return parsed.screenings;
}

export async function createRoomScreening(roomId: string, input: CreateScreeningRequest): Promise<Screening> {
  const path = screeningPath(roomId);
  const body = readCreateScreeningRequest(input);
  if (!body) throw new RoomRequestError('Choose a valid screening title and UTC start time.', 400);
  const screening = boundScreening(await roomRequest(path, 'POST', body), roomId);
  if (screening.status !== 'scheduled' || screening.title !== body.title || screening.startsAt !== body.startsAt) {
    throw unexpectedResponse();
  }
  return screening;
}

export async function respondToRoomScreening(
  roomId: string,
  screeningId: string,
  response: ScreeningRsvp,
): Promise<Screening> {
  if (!isScreeningId(screeningId)) throw new RoomRequestError('Choose a valid screening.', 400);
  const path = screeningPath(roomId, screeningId);
  const body = readScreeningRsvpRequest({ response });
  if (!body) throw new RoomRequestError('Choose a valid RSVP.', 400);
  const screening = boundScreening(await roomRequest(`${path}/rsvp`, 'PUT', body), roomId, screeningId);
  if (screening.status !== 'scheduled' || screening.rsvp !== response) throw unexpectedResponse();
  return screening;
}

export async function cancelRoomScreening(roomId: string, screeningId: string): Promise<Screening> {
  if (!isScreeningId(screeningId)) throw new RoomRequestError('Choose a valid screening.', 400);
  const path = screeningPath(roomId, screeningId);
  const screening = boundScreening(await roomRequest(path, 'DELETE'), roomId, screeningId);
  if (screening.status !== 'cancelled') throw unexpectedResponse();
  return screening;
}
