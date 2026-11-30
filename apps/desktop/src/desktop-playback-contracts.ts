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
  updatedAt: string;
};

export type PlaybackResponse = { playback: PlaybackSnapshot | null; serverTime: string };

export type QueueItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: string;
  addedByUserId: string;
};

export type QueueState = { items: QueueItem[]; revision: number; currentQueueItemId: string | null };

export type PlaybackCommand = 'play' | 'pause' | 'seek' | 'rate' | 'loop' | 'load';

export type PlaybackCommandFields = {
  sourceUrl?: string;
  title?: string;
  positionMs?: number;
  playbackRate?: number;
  loopValue?: boolean;
};
