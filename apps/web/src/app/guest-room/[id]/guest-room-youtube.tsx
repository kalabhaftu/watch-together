'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { useYouTubePlayback } from '../../rooms/[id]/use-youtube-playback';
import { YouTubePlaybackSurface } from '../../rooms/[id]/youtube-playback-surface';
import { roomRequest } from '../../room-request';
import { GuestPlaybackControls, type GuestControlIntent } from './guest-playback-controls';

export function GuestRoomYouTube({ roomId, videoId, snapshot, offset, canControl, busy, onCommand }: {
  roomId: string;
  videoId: string;
  snapshot: PlaybackSnapshot;
  offset: number;
  canControl: boolean;
  busy: boolean;
  onCommand(command: GuestControlIntent): void;
}) {
  const autoLoadedVideoIdRef = useRef<string | null>(null);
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
    isOwner: canControl,
    checkEligibility,
    onOwnerCommand: onCommand,
    onOwnerEnded: () => {},
  });

  useEffect(() => {
    if (!player.controlsReady || player.phase !== 'idle' || autoLoadedVideoIdRef.current === videoId) return;
    autoLoadedVideoIdRef.current = videoId;
    void player.load();
  }, [player.controlsReady, player.load, player.phase, videoId]);

  return (
    <>
    <YouTubePlaybackSurface
      videoId={videoId}
      phase={player.phase}
      showIdleAction={autoLoadedVideoIdRef.current === videoId}
      hostRef={player.hostRef}
      error={player.error}
      autoplayBlocked={player.autoplayBlocked}
      onLoad={() => void player.load()}
      onStartPlayback={player.startPlayback}
      onRetrySynchronization={player.retrySynchronization}
      onReloadPlayer={() => {
        autoLoadedVideoIdRef.current = null;
        player.reload();
      }}
    />
    {player.controlsMode !== 'youtube' && player.phase === 'ready' && (
      <GuestPlaybackControls snapshot={snapshot} offset={offset} duration={player.duration}
        enabled={canControl} busy={busy} onCommand={onCommand} />
    )}
    </>
  );
}
