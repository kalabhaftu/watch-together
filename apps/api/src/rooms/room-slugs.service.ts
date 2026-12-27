import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { normalizeRoomSlug, type RoomSlugResponse, type RoomSlugResolution } from '../../../../packages/contracts/room-slug.js';
import { isUniqueViolation } from '../auth/database-errors.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomSlugs } from '../database/room-slugs.schema.js';
import { roomMembers, rooms } from '../database/rooms.schema.js';

@Injectable()
export class RoomSlugsService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  private async assertOwner(tx: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, lock: 'share' | 'update') {
    const [room] = await tx.select({ ownerId: rooms.ownerId }).from(rooms).where(eq(rooms.id, roomId)).for(lock).limit(1);
    if (!room) throw new NotFoundException('Room not found.');
    const [member] = await tx.select({ role: roomMembers.role }).from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
    if (!member) throw new NotFoundException('Room not found.');
    if (room.ownerId !== userId || member.role !== 'owner') throw new ForbiddenException('Only the room owner can manage its link.');
  }

  async get(roomId: string, userId: string): Promise<RoomSlugResponse> {
    return this.database.db.transaction(async (tx) => {
      await this.assertOwner(tx, roomId, userId, 'share');
      const [row] = await tx.select({ slug: roomSlugs.slug }).from(roomSlugs).where(eq(roomSlugs.roomId, roomId)).limit(1);
      return { slug: row?.slug ?? null };
    });
  }

  async update(roomId: string, userId: string, slug: string | null): Promise<RoomSlugResponse> {
    await this.limiter.consumeShared('room-slug-update', userId, 30, 60_000);
    try {
      return await this.database.db.transaction(async (tx) => {
        await this.assertOwner(tx, roomId, userId, 'update');
        if (slug === null) await tx.delete(roomSlugs).where(eq(roomSlugs.roomId, roomId));
        else {
          const normalized = normalizeRoomSlug(slug);
          if (!normalized) throw new ConflictException('Room link is invalid.');
          await tx.insert(roomSlugs).values({ roomId, slug: normalized })
            .onConflictDoUpdate({ target: roomSlugs.roomId, set: { slug: normalized } });
          return { slug: normalized };
        }
        return { slug: null };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'room_slugs_slug_unique')) {
        throw new ConflictException({ code: 'ROOM_SLUG_TAKEN', message: 'This room link is already in use.' });
      }
      throw error;
    }
  }

  async resolve(value: string, userId: string): Promise<RoomSlugResolution> {
    await this.limiter.consumeShared('room-slug-resolve', userId, 60, 60_000);
    const slug = normalizeRoomSlug(value);
    if (!slug) throw new NotFoundException('Room not found.');
    return this.database.db.transaction(async (tx) => {
      // Resolve the candidate, then lock the room first and recheck the slug.
      // This follows the same lock order as rename and prevents stale resolutions.
      const [candidate] = await tx.select({ roomId: roomSlugs.roomId }).from(roomSlugs).where(eq(roomSlugs.slug, slug)).limit(1);
      if (!candidate) throw new NotFoundException('Room not found.');
      const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, candidate.roomId)).for('share').limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      const [match] = await tx.select({ roomId: roomSlugs.roomId }).from(roomSlugs)
        .where(and(eq(roomSlugs.roomId, room.id), eq(roomSlugs.slug, slug))).limit(1);
      const [member] = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, userId))).limit(1);
      if (!match || !member) throw new NotFoundException('Room not found.');
      return { roomId: room.id };
    });
  }
}
