import { invoke } from '@tauri-apps/api/core';
import type { RoomActivityCommand, RoomActivityKind } from '../../../packages/contracts/room-activities';
import { readRoomActivityCommand, readRoomPlayActivityResponse } from '../../../packages/contracts/room-play-activity-validation';

async function requestActivity(command: string, args: Record<string, unknown>) {
  const value = await invoke<unknown>(command, args);
  const result = readRoomPlayActivityResponse(value);
  if (!result) throw new Error('The activity service returned an unexpected response.');
  return result.session;
}

export function loadDesktopRoomPlayActivity(roomId: string) {
  return requestActivity('desktop_room_play_activity_current', { roomId });
}

export function createDesktopRoomPlayActivity(roomId: string, kind: RoomActivityKind) {
  return requestActivity('desktop_room_play_activity_create', { roomId, kind });
}

export function commandDesktopRoomPlayActivity(roomId: string, sessionId: string, expectedRevision: number, command: RoomActivityCommand) {
  const validated = readRoomActivityCommand(command);
  if (!validated) return Promise.reject(new Error('Invalid activity action.'));
  return requestActivity('desktop_room_play_activity_command', { roomId, sessionId, expectedRevision, command: validated });
}
