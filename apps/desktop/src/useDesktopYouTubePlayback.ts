import { useCallback, useEffect, useRef, useState } from 'react';
import { createYouTubePlaybackHook } from '../../../packages/youtube-player/use-synchronized-playback';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import { checkDesktopYouTubePlaybackEligibility } from './desktop-youtube-playback-client';
import type { YouTubePlaybackCommand } from '../../../packages/youtube-player/use-synchronized-playback';

const useSynchronizedYouTubePlayback = createYouTubePlaybackHook({ useCallback, useEffect, useRef, useState });

export type { YouTubePlaybackCommand, YouTubePlaybackPhase } from '../../../packages/youtube-player/use-synchronized-playback';

type UseDesktopYouTubePlaybackOptions = {
  roomId: string;
  videoId: string | null;
  playback: PlaybackSnapshot | null;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getExpectedPositionSeconds(): number | null;
  isOwner: boolean;
  onOwnerCommand(command: YouTubePlaybackCommand): void;
  onOwnerEnded(): void;
};

export function useDesktopYouTubePlayback({
  roomId,
  videoId,
  playback,
  getPlaybackSnapshot,
  getExpectedPositionSeconds,
  isOwner,
  onOwnerCommand,
  onOwnerEnded,
}: UseDesktopYouTubePlaybackOptions) {
  return useSynchronizedYouTubePlayback({
    videoId,
    playback,
    getPlaybackSnapshot,
    getExpectedPositionSeconds,
    checkEligibility: () => videoId
      ? checkDesktopYouTubePlaybackEligibility(roomId, videoId)
      : Promise.resolve({ status: 'unavailable', reason: 'not-configured' }),
    isOwner,
    nativeControls: true,
    onOwnerCommand,
    onOwnerEnded,
  });
}

export type DesktopYouTubePlaybackController = ReturnType<typeof useDesktopYouTubePlayback>;
