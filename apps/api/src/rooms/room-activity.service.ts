import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, lt } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomActivity, roomMembers, rooms } from '../database/schema.js';
import { decodeRoomActivityCursor, encodeRoomActivityCursor } from './room-activity-cursor.js';
import type { RoomActivityPageInput } from './room-activity-input.js';
import type { RoomActivityKind } from './room-activity-writer.js';

type ActivityPerson = { id: string; username: string; displayName: string } | null;
export type RoomActivityEvent = {
  id: string;
  type: RoomActivityKind;
  createdAt: Date;
  actor: ActivityPerson;
  subject: ActivityPerson;
};
export type RoomActivityPage = { events: RoomActivityEvent[]; nextCursor: string | null };

const actorProfiles = alias(profiles, 'room_activity_actor_profiles');
const subjectProfiles = alias(profiles, 'room_activity_subject_profiles');

function activityPerson(
  id: string | null,
  username: string | null,
  displayName: string | null,
): ActivityPerson {
  return id && username !== null && displayName !== null ? { id, username, displayName } : null;
}

@Injectable()
export class RoomActivityService {
  constructor(private readonly database: DatabaseService) {}

  async list(roomId: string, userId: string, input: RoomActivityPageInput): Promise<RoomActivityPage> {
    const cursor = input.before === undefined ? undefined : decodeRoomActivityCursor(input.before, roomId);

    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      const conditions = [eq(roomActivity.roomId, roomId)];
      if (cursor) conditions.push(lt(roomActivity.sequence, cursor.sequence));
      const rows = await tx
        .select({
          id: roomActivity.id,
          sequence: roomActivity.sequence,
          type: roomActivity.type,
          createdAt: roomActivity.createdAt,
          actorId: roomActivity.actorId,
          actorUsername: actorProfiles.username,
          actorDisplayName: actorProfiles.displayName,
          subjectId: roomActivity.subjectId,
          subjectUsername: subjectProfiles.username,
          subjectDisplayName: subjectProfiles.displayName,
        })
        .from(roomActivity)
        .leftJoin(actorProfiles, eq(actorProfiles.userId, roomActivity.actorId))
        .leftJoin(subjectProfiles, eq(subjectProfiles.userId, roomActivity.subjectId))
        .where(and(...conditions))
        .orderBy(desc(roomActivity.sequence))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const events: RoomActivityEvent[] = pageRows.map((row) => ({
        id: row.id,
        type: row.type,
        createdAt: row.createdAt,
        actor: activityPerson(row.actorId, row.actorUsername, row.actorDisplayName),
        subject: activityPerson(row.subjectId, row.subjectUsername, row.subjectDisplayName),
      }));
      const lastRow = pageRows.at(-1);
      return {
        events,
        nextCursor: hasMore && lastRow ? encodeRoomActivityCursor(roomId, lastRow.sequence) : null,
      };
    });
  }
}
