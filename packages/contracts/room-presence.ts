import { MAX_ROOM_CAPACITY } from './room-capacity';

export type RoomPresenceMember = {
  id: string;
  username: string;
  displayName: string;
  statusText: string | null;
  inRoom: boolean;
  presenceHidden: boolean;
  presence: { status: 'online' | 'offline'; lastSeenAt: string | null };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomPresence(value: unknown): RoomPresenceMember[] | null {
  if (!record(value) || !Array.isArray(value.members) || value.members.length > MAX_ROOM_CAPACITY) return null;
  const members: RoomPresenceMember[] = [];
  const seen = new Set<string>();
  for (const entry of value.members) {
    if (!record(entry) || !record(entry.presence)) return null;
    const { id, username, displayName, statusText, inRoom, presenceHidden } = entry;
    const { status, lastSeenAt } = entry.presence;
    if (typeof id !== 'string' || !UUID.test(id) || seen.has(id.toLowerCase()) ||
      typeof username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(username) ||
      typeof displayName !== 'string' || !displayName.trim() || Array.from(displayName).length > 50 ||
      typeof inRoom !== 'boolean' || typeof presenceHidden !== 'boolean' ||
      (statusText !== null && (typeof statusText !== 'string' || !statusText || statusText !== statusText.trim() ||
        Array.from(statusText).length > 80 || /[\u0000-\u001f\u007f]/u.test(statusText))) ||
      (status !== 'online' && status !== 'offline') ||
      (lastSeenAt !== null && (typeof lastSeenAt !== 'string' || lastSeenAt.length > 40 || !Number.isFinite(Date.parse(lastSeenAt)))) ||
      (presenceHidden && (inRoom || status !== 'offline' || lastSeenAt !== null || statusText !== null))) return null;
    seen.add(id.toLowerCase());
    members.push({ id, username, displayName, statusText, inRoom, presenceHidden, presence: { status, lastSeenAt } });
  }
  return members;
}
