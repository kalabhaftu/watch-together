import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms } from '../database/schema.js';
import { roomSummaryWith, type RoomSummary } from './room-summary.js';

@Injectable()
export class RoomFavoritesService {
  constructor(private readonly database: DatabaseService) {}

  async setFavorite(roomId: string, userId: string, favorite: boolean): Promise<RoomSummary> {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .update(roomMembers)
        .set({ isFavorite: favorite })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .returning({ userId: roomMembers.userId });
      if (!membership) throw new NotFoundException('Room not found.');

      return roomSummaryWith(tx, roomId, userId);
    });
  }
}
