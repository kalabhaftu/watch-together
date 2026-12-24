const HOST_STREAMING_PREFIX = 'watch:host-streaming:';

function hostStreamingKey(roomId: string): string {
  return `${HOST_STREAMING_PREFIX}${roomId}`;
}

/** Whether this tab was streaming the given local-file fingerprint to the room. */
export function readHostStreamingIntent(roomId: string, sourceFingerprint: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(hostStreamingKey(roomId)) === sourceFingerprint;
  } catch {
    return false;
  }
}

/** Remembers this tab's host-stream intent so a refresh or page return can resume publishing. */
export function rememberHostStreamingIntent(
  roomId: string,
  sourceFingerprint: string,
  active: boolean,
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = hostStreamingKey(roomId);
    if (active) {
      window.sessionStorage.setItem(key, sourceFingerprint);
      return;
    }
    if (window.sessionStorage.getItem(key) === sourceFingerprint) window.sessionStorage.removeItem(key);
  } catch {
    // Session storage may be unavailable in private or restricted browsing contexts.
  }
}
