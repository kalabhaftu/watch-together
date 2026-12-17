import type {
  PlaybackCommand as SharedPlaybackCommand,
  PlaybackSnapshot as SharedPlaybackSnapshot,
  PlaybackSource,
  QueueItem,
  RoomQueue,
} from '../../../../packages/contracts/room-playback.js';

export type PlaybackSnapshot = Omit<SharedPlaybackSnapshot, 'updatedAt' | 'streamSessionId'> & {
  streamSessionId: string | null;
  updatedAt: Date;
};
export type QueueItemView = Omit<QueueItem, 'addedAt'> & { addedAt: Date };
export type QueueState = Omit<RoomQueue, 'items'> & { items: QueueItemView[] };
export type PlaybackCommand = SharedPlaybackCommand;
export type { PlaybackSource };
