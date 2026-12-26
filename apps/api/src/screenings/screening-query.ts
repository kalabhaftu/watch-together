import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { Screening } from '../../../../packages/contracts/scheduled-screenings.js';
import { roomScreeningRsvps, roomScreenings } from '../database/schema.js';
import type { ScreeningTransaction } from './screening-access.js';

type ScreeningRow = typeof roomScreenings.$inferSelect;

export async function serializeScreenings(
  tx: ScreeningTransaction, rows: ScreeningRow[], userId: string,
): Promise<Screening[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const [counts, own] = await Promise.all([
    tx.select({
      id: roomScreeningRsvps.screeningId,
      going: sql<number>`count(*) filter (where ${roomScreeningRsvps.response} = 'going')::int`,
      maybe: sql<number>`count(*) filter (where ${roomScreeningRsvps.response} = 'maybe')::int`,
      declined: sql<number>`count(*) filter (where ${roomScreeningRsvps.response} = 'declined')::int`,
    }).from(roomScreeningRsvps).where(inArray(roomScreeningRsvps.screeningId, ids))
      .groupBy(roomScreeningRsvps.screeningId),
    tx.select({ id: roomScreeningRsvps.screeningId, response: roomScreeningRsvps.response })
      .from(roomScreeningRsvps).where(and(
        inArray(roomScreeningRsvps.screeningId, ids), eq(roomScreeningRsvps.userId, userId),
      )),
  ]);
  const countMap = new Map(counts.map(({ id, ...count }) => [id, count]));
  const responseMap = new Map(own.map((row) => [row.id, row.response]));
  return rows.map((row) => ({
    id: row.id, roomId: row.roomId, title: row.title, startsAt: row.startsAt.toISOString(),
    status: row.status, rsvp: responseMap.get(row.id) ?? null,
    counts: countMap.get(row.id) ?? { going: 0, maybe: 0, declined: 0 },
  }));
}

export function upcomingScreenings(tx: ScreeningTransaction, roomId: string, now: Date) {
  return tx.select().from(roomScreenings)
    .where(and(eq(roomScreenings.roomId, roomId), eq(roomScreenings.status, 'scheduled'), gt(roomScreenings.startsAt, now)))
    .orderBy(asc(roomScreenings.startsAt), asc(roomScreenings.id)).limit(100);
}
