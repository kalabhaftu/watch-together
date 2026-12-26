export type TourKind = 'home' | 'room';
export type TourSurface = TourKind | 'guest-room';

const version = 'watch:tour:v1';
const fallbackSeen = new Set<string>();

function seenKey(accountId: string, kind: TourSurface) {
  return `${version}:${accountId}:${kind}`;
}

export function hasSeenTour(accountId: string, kind: TourSurface): boolean {
  const key = seenKey(accountId, kind);
  try {
    return localStorage.getItem(key) === 'seen' || fallbackSeen.has(key);
  } catch {
    return fallbackSeen.has(key);
  }
}

export function markTourSeen(accountId: string, kind: TourSurface) {
  const key = seenKey(accountId, kind);
  fallbackSeen.add(key);
  try { localStorage.setItem(key, 'seen'); } catch { /* Keep the current tab's fallback. */ }
}

export function rememberTourRoom(accountId: string, roomId: string) {
  try { localStorage.setItem(`${version}:${accountId}:last-room`, roomId); } catch { /* Storage may be disabled. */ }
}

export function lastTourRoom(accountId: string): string | null {
  try {
    const id = localStorage.getItem(`${version}:${accountId}:last-room`);
    return id && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ? id : null;
  } catch { return null; }
}

export function requestTourReplay(accountId: string, kind: TourKind) {
  try { sessionStorage.setItem(`${version}:replay`, `${accountId}:${kind}`); } catch { /* Storage may be disabled. */ }
}

export function consumeTourReplay(accountId: string, kind: TourKind): boolean {
  try {
    const key = `${version}:replay`;
    if (sessionStorage.getItem(key) !== `${accountId}:${kind}`) return false;
    sessionStorage.removeItem(key);
    return true;
  } catch { return false; }
}
