import {
  readPlaybackResponse as readSharedPlaybackResponse,
  readQueueItemResponse as readSharedQueueItemResponse,
  readRoomQueue as readSharedRoomQueue,
} from '../../../../packages/contracts/room-playback';

export { playbackSourceKey } from '../../../../packages/contracts/room-playback';

export type {
  PlaybackCommand,
  PlaybackResponse,
  PlaybackSnapshot,
  PlaybackSource,
  QueueItem,
  RoomQueue,
} from '../../../../packages/contracts/room-playback';

const ALLOW_INSECURE_LOCALHOST = process.env.NODE_ENV === 'development';

export function readPlaybackResponse(value: unknown, expectedRoomId: string) {
  return readSharedPlaybackResponse(value, expectedRoomId, ALLOW_INSECURE_LOCALHOST);
}

export function readRoomQueue(value: unknown, expectedRoomId: string) {
  return readSharedRoomQueue(value, expectedRoomId, ALLOW_INSECURE_LOCALHOST);
}

export function readQueueItemResponse(value: unknown, expectedRoomId: string) {
  return readSharedQueueItemResponse(value, expectedRoomId, ALLOW_INSECURE_LOCALHOST);
}
