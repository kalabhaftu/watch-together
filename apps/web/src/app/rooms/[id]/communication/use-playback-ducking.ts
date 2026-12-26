'use client';

import { useCallback, useEffect, useState } from 'react';
import { PLAYBACK_DUCKING_RELEASE_MS } from '../../../../../../../packages/contracts/playback-ducking';
import { useRoomCall } from './room-call-context';

function preferenceKey(roomId: string): string {
  return `watch:playback-ducking:v1:${roomId}`;
}

function readPreference(roomId: string): boolean {
  try {
    return window.localStorage.getItem(preferenceKey(roomId)) === 'on';
  } catch {
    return false;
  }
}

export function usePlaybackDucking(roomId: string, playbackAvailable: boolean) {
  const { audio, isActive } = useRoomCall();
  const [preference, setPreference] = useState<{ roomId: string; enabled: boolean } | null>(null);
  const [heldRoom, setHeldRoom] = useState<string | null>(null);
  const enabled = preference?.roomId === roomId && preference.enabled;
  const localIdentity = audio.room?.localParticipant.identity;
  const speaking = Boolean(
    isActive && audio.state === 'connected' && localIdentity &&
    [...audio.activeSpeakerIdentities].some((identity) => identity !== localIdentity),
  );

  useEffect(() => {
    const sync = () => setPreference({ roomId, enabled: readPreference(roomId) });
    sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === preferenceKey(roomId)) sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [roomId]);

  const setEnabled = useCallback((next: boolean) => {
    setPreference({ roomId, enabled: next });
    try {
      window.localStorage.setItem(preferenceKey(roomId), next ? 'on' : 'off');
    } catch {
      // The preference remains usable for this visit when storage is unavailable.
    }
  }, [roomId]);

  useEffect(() => {
    if (!enabled || !playbackAvailable || !isActive || audio.state !== 'connected') {
      setHeldRoom(null);
      return;
    }
    if (speaking) {
      setHeldRoom(roomId);
      return;
    }
    const timer = window.setTimeout(() => setHeldRoom(null), PLAYBACK_DUCKING_RELEASE_MS);
    return () => window.clearTimeout(timer);
  }, [audio.state, enabled, isActive, playbackAvailable, roomId, speaking]);

  return {
    enabled,
    setEnabled,
    ducking: Boolean(enabled && playbackAvailable && isActive && audio.state === 'connected' &&
      (speaking || heldRoom === roomId)),
  };
}
