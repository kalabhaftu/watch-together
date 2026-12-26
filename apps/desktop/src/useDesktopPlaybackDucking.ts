import { useEffect, useState } from 'react';
import { PLAYBACK_DUCKING_RELEASE_MS } from '../../../packages/contracts/playback-ducking';

function storageKey(roomId: string): string {
  return `watch.playback-ducking.${roomId.toLowerCase()}`;
}

function readEnabled(roomId: string): boolean {
  try { return window.localStorage.getItem(storageKey(roomId)) === 'true'; } catch { return false; }
}

export function useDesktopPlaybackDucking(roomId: string, voiceConnected: boolean, remoteSpeaking: boolean) {
  const [preference, setPreference] = useState<{ roomId: string; enabled: boolean } | null>(null);
  const [heldRoom, setHeldRoom] = useState<string | null>(null);
  const enabled = preference?.roomId === roomId ? preference.enabled : readEnabled(roomId);

  useEffect(() => {
    if (!enabled || !voiceConnected) { setHeldRoom(null); return; }
    if (remoteSpeaking) { setHeldRoom(roomId); return; }
    const timer = window.setTimeout(() => setHeldRoom(null), PLAYBACK_DUCKING_RELEASE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, voiceConnected, remoteSpeaking, roomId]);

  function setEnabled(next: boolean) {
    setPreference({ roomId, enabled: next });
    try { window.localStorage.setItem(storageKey(roomId), String(next)); } catch { /* Device storage is optional. */ }
  }

  return { enabled, setEnabled, ducking: enabled && voiceConnected && (remoteSpeaking || heldRoom === roomId) };
}
