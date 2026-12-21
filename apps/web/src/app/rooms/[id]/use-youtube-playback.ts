'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createYouTubePlaybackHook } from '../../../../../../packages/youtube-player/use-synchronized-playback';
import { expectedPlaybackPositionSeconds } from './playback-sync-clock';
import { roomRequest } from '../../room-request';
import type { PlaybackSnapshot } from '../../playback-contracts';
import type { YouTubePlaybackCommand } from '../../../../../../packages/youtube-player/use-synchronized-playback';

const useSynchronizedYouTubePlayback = createYouTubePlaybackHook({ useCallback, useEffect, useRef, useState });

export type { YouTubePlaybackCommand, YouTubePlaybackPhase } from '../../../../../../packages/youtube-player/use-synchronized-playback';

type UseYouTubePlaybackOptions = {
  roomId: string;
  videoId: string | null;
  playback: PlaybackSnapshot | null;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getServerOffsetMs(): number;
  isOwner: boolean;
  onOwnerCommand(command: YouTubePlaybackCommand): void;
  onOwnerEnded(): void;
  checkEligibility?(): Promise<unknown>;
};

export function useYouTubePlayback({
  roomId,
  videoId,
  playback,
  getPlaybackSnapshot,
  getServerOffsetMs,
  isOwner,
  onOwnerCommand,
  onOwnerEnded,
  checkEligibility,
}: UseYouTubePlaybackOptions) {
  return useSynchronizedYouTubePlayback({
    videoId,
    playback,
    getPlaybackSnapshot,
    getExpectedPositionSeconds: () => {
      const snapshot = getPlaybackSnapshot();
      return snapshot ? expectedPlaybackPositionSeconds(snapshot, getServerOffsetMs(), Date.now()) : null;
    },
    checkEligibility: checkEligibility ?? (() => roomRequest(
      `/api/rooms/${encodeURIComponent(roomId)}/playback/youtube/${encodeURIComponent(videoId ?? '')}/eligibility`,
      'GET',
    )),
    isOwner,
    onOwnerCommand,
    onOwnerEnded,
  });
}

export type YouTubePlaybackController = ReturnType<typeof useYouTubePlayback>;
