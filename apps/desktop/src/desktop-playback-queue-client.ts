import { invoke } from '@tauri-apps/api/core';
import {
  readPlaybackResponse,
  readQueueItemResponse,
  readRoomQueue,
} from '../../../packages/contracts/room-playback';
import type { PlaybackResponse, QueueState } from './desktop-playback-contracts';
import { readRoomQueueMoveDirection, type RoomQueueMoveDirection } from '../../../packages/contracts/room-queue-move';
import { readRoomQueueImportRequest, readRoomQueueImportResponse, type RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';

const ALLOW_INSECURE_LOCAL_MEDIA = import.meta.env.DEV;
export type DesktopQueueMoveDirection = RoomQueueMoveDirection;

export async function importDesktopPlaybackQueue(roomId: string, request: RoomQueueImportRequest): Promise<QueueState> {
  const parsed = readRoomQueueImportRequest(request, ALLOW_INSECURE_LOCAL_MEDIA);
  if (!parsed) throw new Error('The queue import is invalid.');
  const result = await invoke<unknown>('desktop_import_queue_items', { roomId, request: parsed });
  const queue = readRoomQueueImportResponse(result, roomId.toLowerCase(), ALLOW_INSECURE_LOCAL_MEDIA);
  if (!queue) throw new Error('The queue service returned an unexpected response.');
  return queue;
}

export async function loadDesktopPlaybackQueue(roomId: string): Promise<QueueState> {
  const result = await invoke<unknown>('desktop_get_queue', { roomId });
  const queue = readRoomQueue(result, roomId.toLowerCase(), ALLOW_INSECURE_LOCAL_MEDIA);
  if (!queue) throw new Error('The queue service returned an unexpected response.');
  return queue;
}

export async function addDesktopPlaybackQueueItem(roomId: string, sourceUrl: string, title: string) {
  const result = await invoke<unknown>('desktop_add_queue_item', { roomId, sourceUrl, title });
  const parsed = readQueueItemResponse(result, roomId.toLowerCase(), ALLOW_INSECURE_LOCAL_MEDIA);
  if (!parsed) throw new Error('The queue service returned an unexpected response.');
  return parsed;
}

export async function removeDesktopPlaybackQueueItem(roomId: string, itemId: string, expectedRevision: number): Promise<QueueState> {
  const result = await invoke<unknown>('desktop_remove_queue_item', { roomId, itemId, expectedRevision });
  const queue = readRoomQueue(result, roomId.toLowerCase(), ALLOW_INSECURE_LOCAL_MEDIA);
  if (!queue) throw new Error('The queue service returned an unexpected response.');
  return queue;
}

export async function moveDesktopPlaybackQueueItem(
  roomId: string, itemId: string, expectedRevision: number, direction: DesktopQueueMoveDirection,
): Promise<QueueState> {
  const validDirection = readRoomQueueMoveDirection(direction);
  if (!validDirection) throw new Error('The queue move direction is invalid.');
  const result = await invoke<unknown>('desktop_move_queue_item', { roomId, itemId, expectedRevision, direction: validDirection });
  const queue = readRoomQueue(result, roomId.toLowerCase(), ALLOW_INSECURE_LOCAL_MEDIA);
  if (!queue || queue.revision < expectedRevision || !queue.items.some((item) => item.id === itemId)) {
    throw new Error('The queue service returned an unexpected response.');
  }
  return queue;
}

export async function advanceDesktopPlaybackQueue(roomId: string, expectedRevision: number, itemId?: string): Promise<PlaybackResponse> {
  const result = await invoke<unknown>('desktop_next_queue_item', {
    roomId, expectedRevision, itemId: itemId ?? null, requestId: crypto.randomUUID(),
  });
  const response = readPlaybackResponse(result, roomId.toLowerCase(), ALLOW_INSECURE_LOCAL_MEDIA);
  if (!response) throw new Error('The playback service returned an unexpected response.');
  return response;
}
