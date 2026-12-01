import { invoke } from '@tauri-apps/api/core';
import {
  isValidRoomActivityCursor,
  readRoomActivityPage,
  type RoomActivityPage,
} from './desktop-room-activity-contract';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 30;

export async function loadDesktopRoomActivity(roomId: string, before?: string | null): Promise<RoomActivityPage> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');
  if (before && !isValidRoomActivityCursor(before)) throw new Error('Room activity cursor is invalid.');

  const response: unknown = await invoke('desktop_list_room_activity', {
    roomId,
    limit: PAGE_SIZE,
    before: before ?? null,
  });
  const page = readRoomActivityPage(response, PAGE_SIZE);
  if (!page) throw new Error('The room activity service returned an unexpected response.');
  return page;
}
