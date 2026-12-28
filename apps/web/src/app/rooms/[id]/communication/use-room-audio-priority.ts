'use client';

import { useEffect, useState } from 'react';
import { RoomEvent, Track, type RemoteTrackPublication, type Room } from 'livekit-client';
import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';
import { isVeryPoorCameraConnection } from '../../../../../../../packages/contracts/camera-auto-disable';

const PAUSE_DELAY_MS = 15_000;
const RECOVERY_DELAY_MS = 30_000;

function connectionHealth(estimate: NetworkQualitySnapshot): 'poor' | 'recovered' | 'unknown' {
  if (estimate.state !== 'available' || !estimate.online || estimate.estimateSource !== 'browser') return 'unknown';
  if (isVeryPoorCameraConnection(estimate)) return 'poor';
  const type = estimate.effectiveType?.toLowerCase();
  if ((type === '3g' || type === '4g' || (estimate.downlinkMbps !== null && estimate.downlinkMbps >= 0.5)) &&
      (estimate.rttMs === null || estimate.rttMs < 1_000)) return 'recovered';
  return 'unknown';
}

/** Pause only incoming camera subscriptions. Audio and screen tracks remain untouched. */
function pauseRemoteCameras(room: Room): () => void {
  const paused = new Set<RemoteTrackPublication>();
  function pause(publication: RemoteTrackPublication) {
    if (publication.source !== Track.Source.Camera || !publication.isDesired) return;
    paused.add(publication);
    publication.setSubscribed(false);
  }
  function scan() {
    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.videoTrackPublications.values()) pause(publication);
    }
  }
  function unpublished(publication: RemoteTrackPublication) { paused.delete(publication); }
  room.on(RoomEvent.TrackPublished, pause);
  room.on(RoomEvent.TrackUnpublished, unpublished);
  room.on(RoomEvent.Reconnected, scan);
  scan();
  return () => {
    room.off(RoomEvent.TrackPublished, pause);
    room.off(RoomEvent.TrackUnpublished, unpublished);
    room.off(RoomEvent.Reconnected, scan);
    const current = new Set<RemoteTrackPublication>();
    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.videoTrackPublications.values()) current.add(publication);
    }
    for (const publication of paused) {
      if (current.has(publication) && !publication.isDesired) publication.setSubscribed(true);
    }
  };
}

export function useRoomAudioPriority(room: Room, estimate: NetworkQualitySnapshot) {
  const [enabled, setEnabled] = useState(false);
  const [paused, setPaused] = useState(false);
  const health = connectionHealth(estimate);
  const supported = estimate.state === 'checking' ||
    (estimate.state === 'available' && estimate.estimateSource === 'browser');

  useEffect(() => {
    if (!enabled || !supported) {
      setPaused(false);
      if (!supported) setEnabled(false);
      return;
    }
    const shouldPause = !paused && health === 'poor';
    const shouldResume = paused && health === 'recovered';
    if (!shouldPause && !shouldResume) return;
    const timer = window.setTimeout(() => setPaused(shouldPause), shouldPause ? PAUSE_DELAY_MS : RECOVERY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, supported, paused, health]);

  useEffect(() => {
    if (paused) return pauseRemoteCameras(room);
  }, [room, paused]);

  return { enabled, setEnabled, paused, supported };
}
