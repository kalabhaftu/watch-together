import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull, or } from 'drizzle-orm';
import type { AccountExportScreening } from '../../../../packages/contracts/account-export-screenings.js';
import { roomMembers, roomScreeningRsvps, roomScreenings, rooms } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportScreeningsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportScreening[]> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          id: roomScreenings.id,
          roomId: roomScreenings.roomId,
          title: roomScreenings.title,
          startsAt: roomScreenings.startsAt,
          status: roomScreenings.status,
          ownerId: rooms.ownerId,
          rsvp: roomScreeningRsvps.response,
        })
        .from(roomScreenings)
        .innerJoin(rooms, eq(rooms.id, roomScreenings.roomId))
        .innerJoin(roomMembers, and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.userId, userId)))
        .leftJoin(roomScreeningRsvps, and(
          eq(roomScreeningRsvps.roomId, rooms.id),
          eq(roomScreeningRsvps.screeningId, roomScreenings.id),
          eq(roomScreeningRsvps.userId, userId),
        ))
        .where(or(eq(rooms.ownerId, userId), isNotNull(roomScreeningRsvps.response)))
        .orderBy(asc(roomScreenings.startsAt), asc(roomScreenings.id))
        .limit(limit)
        .offset(offset),
      'room screenings',
    );

    return rows.map((row) => ({
      id: row.id,
      roomId: row.roomId,
      title: row.title,
      startsAt: row.startsAt.toISOString(),
      status: row.status,
      rsvp: row.rsvp,
      ownedRoom: row.ownerId === userId,
    }));
  }
}
