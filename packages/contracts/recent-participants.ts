import { MAX_ROOM_CAPACITY } from './room-capacity';

export type RecentParticipant = {
  id: string;
  username: string;
  displayName: string;
  lastSeenAt: string;
};

export type RecentParticipantsResponse = { participants: RecentParticipant[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function readRecentParticipantsResponse(value: unknown): RecentParticipantsResponse | null {
  if (typeof value !== 'object' || value === null || !('participants' in value) ||
    !Array.isArray(value.participants) || value.participants.length > MAX_ROOM_CAPACITY) return null;
  const participants: RecentParticipant[] = [];
  const seen = new Set<string>();
  for (const row of value.participants) {
    if (typeof row !== 'object' || row === null || typeof row.id !== 'string' || !UUID.test(row.id) ||
      typeof row.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(row.username) ||
      typeof row.displayName !== 'string' || !row.displayName.trim() || Array.from(row.displayName).length > 50 ||
      typeof row.lastSeenAt !== 'string' || row.lastSeenAt.length > 40 ||
      !Number.isFinite(Date.parse(row.lastSeenAt))) return null;
    const id = row.id.toLowerCase();
    if (seen.has(id)) return null;
    seen.add(id);
    participants.push({ id, username: row.username, displayName: row.displayName, lastSeenAt: row.lastSeenAt });
  }
  return { participants };
}
