import { invoke } from '@tauri-apps/api/core';
import {
  isScreeningId, readCreateScreeningRequest, readScreeningResponse, readScreeningRsvpRequest,
  readScreeningsResponse, type CreateScreeningRequest, type Screening, type ScreeningRsvp,
} from '../../../packages/contracts/scheduled-screenings';

function checkId(id: string) {
  if (!isScreeningId(id)) throw new Error('Choose a valid room or screening.');
}

function unexpected(): never {
  throw new Error('The screenings service returned an unexpected response.');
}

function boundResult(value: unknown, roomId: string, screeningId?: string): Screening {
  const parsed = readScreeningResponse(value);
  if (!parsed || parsed.screening.roomId !== roomId.toLowerCase() ||
    (screeningId && parsed.screening.id !== screeningId.toLowerCase())) return unexpected();
  return parsed.screening;
}

export async function listDesktopRoomScreenings(roomId: string): Promise<Screening[]> {
  checkId(roomId);
  const parsed = readScreeningsResponse(await invoke<unknown>('desktop_list_room_screenings', { roomId }));
  if (!parsed || parsed.screenings.some((item) => item.roomId !== roomId.toLowerCase() || item.status !== 'scheduled') ||
    new Set(parsed.screenings.map((item) => item.id)).size !== parsed.screenings.length) return unexpected();
  return parsed.screenings;
}

export async function createDesktopRoomScreening(roomId: string, input: CreateScreeningRequest): Promise<Screening> {
  checkId(roomId);
  const body = readCreateScreeningRequest(input);
  if (!body) throw new Error('Choose a valid screening title and start time.');
  const result = boundResult(await invoke<unknown>('desktop_create_room_screening', { roomId, ...body }), roomId);
  if (result.status !== 'scheduled' || result.title !== body.title || result.startsAt !== body.startsAt) return unexpected();
  return result;
}

export async function respondToDesktopRoomScreening(roomId: string, screeningId: string, response: ScreeningRsvp): Promise<Screening> {
  checkId(roomId);
  checkId(screeningId);
  const body = readScreeningRsvpRequest({ response });
  if (!body) throw new Error('Choose a valid RSVP.');
  const result = boundResult(await invoke<unknown>('desktop_respond_room_screening', { roomId, screeningId, ...body }), roomId, screeningId);
  if (result.status !== 'scheduled' || result.rsvp !== response) return unexpected();
  return result;
}

export async function cancelDesktopRoomScreening(roomId: string, screeningId: string): Promise<Screening> {
  checkId(roomId);
  checkId(screeningId);
  const result = boundResult(await invoke<unknown>('desktop_cancel_room_screening', { roomId, screeningId }), roomId, screeningId);
  if (result.status !== 'cancelled') return unexpected();
  return result;
}
