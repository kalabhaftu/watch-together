'use client';

import { useCallback } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { useYouTubePlayback } from '../../rooms/[id]/use-youtube-playback';
import { YouTubePlaybackSurface } from '../../rooms/[id]/youtube-playback-surface';
import { roomRequest } from '../../room-request';

export function GuestRoomYouTube({ roomId, videoId, snapshot, offset }: {
  roomId: string;
  videoId: string;
  snapshot: PlaybackSnapshot;
  offset: number;
}) {
  const checkEligibility = useCallback(
    () => roomRequest(`/api/room-guest/${roomId}/youtube/${videoId}`, 'GET'),
    [roomId, videoId],
  );
  const player = useYouTubePlayback({
    roomId,
    videoId,
    playback: snapshot,
    getPlaybackSnapshot: () => snapshot,
    getServerOffsetMs: () => offset,
    isOwner: false,
    checkEligibility,
    onOwnerCommand: () => {},
    onOwnerEnded: () => {},
  });

  return (
    <YouTubePlaybackSurface
      videoId={videoId}
      phase={player.phase}
      hostRef={player.hostRef}
      error={player.error}
      autoplayBlocked={player.autoplayBlocked}
      onLoad={() => void player.load()}
      onStartPlayback={player.startPlayback}
      onRetrySynchronization={player.retrySynchronization}
      onUnload={player.unload}
    />
  );
}
