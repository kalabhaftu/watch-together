export type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  sourceUrl: string;
  title: string;
  positionMs: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  currentQueueItemId: string | null;
  updatedAt: Date;
};

export type QueueItemView = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: Date;
  addedByUserId: string;
};

export type QueueState = {
  items: QueueItemView[];
  revision: number;
  currentQueueItemId: string | null;
};

export type PlaybackCommand =
  | { expectedRevision: number; command: 'load'; sourceUrl: string; title: string }
  | { expectedRevision: number; command: 'play' }
  | { expectedRevision: number; command: 'pause' }
  | { expectedRevision: number; command: 'seek'; positionMs: number }
  | { expectedRevision: number; command: 'rate'; playbackRate: number }
  | { expectedRevision: number; command: 'loop'; loop: boolean };
