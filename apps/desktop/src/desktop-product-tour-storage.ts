export type DesktopTourKind = 'home' | 'room';

const prefix = 'watch.desktop.tours.v1';
const pending = new Set<string>();
const memory = new Map<string, string>();
const key = (accountId: string, name: string) => `${prefix}.${encodeURIComponent(accountId)}.${name}`;

function read(name: string) {
  try { return localStorage.getItem(name) ?? memory.get(name) ?? null; }
  catch { return memory.get(name) ?? null; }
}

function write(name: string, value: string) {
  memory.set(name, value);
  try { localStorage.setItem(name, value); } catch { /* Storage may be disabled. */ }
}

export function desktopTourSeen(accountId: string, kind: DesktopTourKind) {
  return read(key(accountId, kind)) === 'seen';
}

export function markDesktopTourSeen(accountId: string, kind: DesktopTourKind) {
  write(key(accountId, kind), 'seen');
}

export function requestDesktopTour(accountId: string, kind: DesktopTourKind) {
  pending.add(key(accountId, kind));
}

export function consumeDesktopTour(accountId: string, kind: DesktopTourKind) {
  const name = key(accountId, kind);
  const requested = pending.has(name);
  pending.delete(name);
  return requested;
}

export function rememberDesktopTourRoom(accountId: string, roomId: string) {
  write(key(accountId, 'last-room'), roomId);
}

export function lastDesktopTourRoom(accountId: string) {
  return read(key(accountId, 'last-room'));
}
