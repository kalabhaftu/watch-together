import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMediaPicks, readRoomMediaPicksUpdate, type RoomMediaPickItem, type RoomMediaPicksUpdate,
} from '../../../packages/contracts/room-media-picks';

function readPicks(value: unknown, roomId: string) {
  const result = readRoomMediaPicks(value, roomId, import.meta.env.DEV);
  if (!result) throw new Error('The room picks service returned an unexpected response.');
  return result;
}

export async function loadDesktopRoomMediaPicks(roomId: string) {
  return readPicks(await invoke('desktop_get_room_media_picks', { roomId }), roomId);
}

export async function saveDesktopRoomMediaPicks(roomId: string, input: RoomMediaPicksUpdate) {
  const request = readRoomMediaPicksUpdate(input);
  if (!request) throw new Error('Choose up to 30 unique items and a valid revision.');
  const result = readPicks(await invoke('desktop_set_room_media_picks', { roomId, ...request }), roomId);
  if (!result.canManage || result.revision !== request.expectedRevision + 1 || result.items.length !== request.itemIds.length ||
    result.items.some((item, index) => item.id !== request.itemIds[index])) {
    throw new Error('The room picks update could not be confirmed.');
  }
  return result;
}

export async function loadDesktopRoomPickOptions(roomId: string): Promise<RoomMediaPickItem[]> {
  const response: unknown = await invoke('desktop_list_watchlist', { roomId });
  if (typeof response !== 'object' || response === null || !('items' in response) || !Array.isArray(response.items) || response.items.length > 100) {
    throw new Error('The room watchlist returned an unexpected response.');
  }
  const items = response.items.map((item: unknown) => readRoomMediaPicks({ items: [item], revision: 0, canManage: false }, roomId, import.meta.env.DEV)?.items[0]);
  if (items.some((item) => !item) || new Set(items.map((item) => item?.id)).size !== items.length) {
    throw new Error('The room watchlist returned an unexpected response.');
  }
  return items as RoomMediaPickItem[];
}
