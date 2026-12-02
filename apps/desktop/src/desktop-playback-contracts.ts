import type {
  PlaybackCommand as PlaybackCommandContract,
  PlaybackResponse,
  PlaybackSnapshot,
  PlaybackSource,
  QueueItem,
  RoomQueue,
} from '../../../packages/contracts/room-playback';

export type { PlaybackResponse, PlaybackSnapshot, PlaybackSource, QueueItem };
export type QueueState = RoomQueue;
export type PlaybackCommand = PlaybackCommandContract['command'];

export type PlaybackCommandFields = {
  source?: PlaybackSource;
  title?: string;
  positionMs?: number;
  playbackRate?: number;
  loopValue?: boolean;
};
