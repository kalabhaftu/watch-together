'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createYouTubePlaybackHook } from '../../../../../../packages/youtube-player/use-synchronized-playback';
import { expectedPlaybackPositionSeconds, playbackNowMs } from './playback-sync-clock';
import { roomRequest } from '../../room-request';
import type { PlaybackSnapshot } from '../../playback-contracts';
import type { YouTubePlaybackCommand } from '../../../../../../packages/youtube-player/use-synchronized-playback';
import { useYouTubeControlsPreference } from '../../media-playback/youtube-controls-preference';

const useSynchronizedYouTubePlayback = createYouTubePlaybackHook({ useCallback, useEffect, useRef, useState });

export type { YouTubePlaybackCommand, YouTubePlaybackPhase } from '../../../../../../packages/youtube-player/use-synchronized-playback';

type UseYouTubePlaybackOptions = {
  roomId: string;
  videoId: string | null;
  playback: PlaybackSnapshot | null;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getServerOffsetMs(): number;
  isOwner: boolean;
  notifyWhenUnqueuedEnded?: boolean;
  onOwnerCommand(command: YouTubePlaybackCommand): void;
  onOwnerEnded(durationSeconds: number): void;
  checkEligibility?(): Promise<unknown>;
};

export function useYouTubePlayback({
  roomId,
  videoId,
  playback,
  getPlaybackSnapshot,
  getServerOffsetMs,
  isOwner,
  notifyWhenUnqueuedEnded,
  onOwnerCommand,
  onOwnerEnded,
  checkEligibility,
}: UseYouTubePlaybackOptions) {
  const controlsPreference = useYouTubeControlsPreference();
  const playbackState = useSynchronizedYouTubePlayback({
    videoId,
    playback,
    getPlaybackSnapshot,
    getExpectedPositionSeconds: () => {
      const snapshot = getPlaybackSnapshot();
      return snapshot ? expectedPlaybackPositionSeconds(snapshot, getServerOffsetMs(), playbackNowMs()) : null;
    },
    checkEligibility: checkEligibility ?? (() => roomRequest(
      `/api/rooms/${encodeURIComponent(roomId)}/playback/youtube/${encodeURIComponent(videoId ?? '')}/eligibility`,
      'GET',
    )),
    isOwner,
    notifyWhenUnqueuedEnded,
    nativeControls: controlsPreference.mode !== 'watch',
    onOwnerCommand,
    onOwnerEnded,
  });
  return {
    ...playbackState,
    controlsMode: controlsPreference.mode,
    controlsReady: controlsPreference.ready,
  };
}

export type YouTubePlaybackController = ReturnType<typeof useYouTubePlayback>;
