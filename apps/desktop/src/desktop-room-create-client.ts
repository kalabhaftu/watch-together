import { invoke } from '@tauri-apps/api/core';
import { readCreateRoomRequest, type CreateRoomRequest } from '../../../packages/contracts/room-create';
import { readRoomFromResponse, type RoomSummary } from '../../../packages/contracts/room-summary';

export const ALLOW_LOCAL_VIDEO = import.meta.env.DEV;

export async function createDesktopRoom(input: CreateRoomRequest): Promise<RoomSummary> {
  const body = readCreateRoomRequest(input, ALLOW_LOCAL_VIDEO);
  if (!body) throw new Error('Check the room information and try again.');
  const room = readRoomFromResponse(await invoke<unknown>('desktop_create_room', {
    name: body.name, initialSource: body.initialSource ?? null,
  }));
  if (!room || room.name !== body.name || room.role !== 'owner') {
    throw new Error('The room service returned an unexpected response.');
  }
  return room;
}

/** A missing response may follow a committed request. Never automatically repeat it. */
export function isUncertainRoomCreation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return true;
  const value = error as { status?: unknown; code?: unknown };
  if (value.code === 'invalid_argument' || value.code === 'api_not_configured') return false;
  return typeof value.status !== 'number' || value.status === 408 || value.status === 425 || value.status >= 500;
}

export function roomCreationError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The request could not be completed. Try again.';
}
