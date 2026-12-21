import { sql } from 'drizzle-orm';
import { roomGuestSessions, roomInvites } from '../database/schema.js';

export function hasActiveInviteGuests(now: Date) {
  return sql<boolean>`exists (
    select 1 from ${roomGuestSessions}
    where ${roomGuestSessions.inviteId} = ${roomInvites.id}
      and ${roomGuestSessions.expiresAt} > ${now}
  )`;
}
