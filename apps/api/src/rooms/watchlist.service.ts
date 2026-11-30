import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, rooms, roomWatchlistItems } from '../database/schema.js';

const MAX_WATCHLIST_ITEMS_PER_ROOM = 100;
const WATCHLIST_ADDITIONS_PER_USER_PER_HOUR = 30;

export type CreateWatchlistItemInput = { sourceUrl: string; title?: string };

type WatchlistRow = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  addedByUserId: string;
  addedAt: Date;
};

function view(row: WatchlistRow) {
  return { ...row, addedAt: row.addedAt.toISOString() };
}

function validateSourceUrl(value: string): string {
  if (Buffer.byteLength(value, 'utf8') > 2_048 || /[\u0000-\u001f\u007f-\u009f]/u.test(value)) {
    throw new BadRequestException('The media URL is invalid.');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException('The media URL must be an absolute HTTPS URL.');
  }

  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const allowedProtocol = url.protocol === 'https:' ||
    (process.env.NODE_ENV === 'development' && localHost && url.protocol === 'http:');
  if (!allowedProtocol || !url.hostname || url.username || url.password) {
    throw new BadRequestException('The media URL must use HTTPS and cannot include credentials.');
  }
  return url.toString();
}

function cleanTitle(value: string | undefined, url: URL): string {
  if (value !== undefined) {
    const title = value.trim();
    if (
      title &&
      Array.from(title).length <= 120 &&
      Buffer.byteLength(title, 'utf8') <= 480 &&
      !/[\u0000-\u001f\u007f-\u009f]/u.test(title)
    ) {
      return title;
    }
    if (title) throw new BadRequestException('Title must be plain text up to 120 characters.');
  }

  const pathPart = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
  let inferred = '';
  try {
    inferred = decodeURIComponent(pathPart)
      .replace(/\.[a-z0-9]{1,8}$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/[\u0000-\u001f\u007f-\u009f]/gu, '')
      .trim();
  } catch {
    inferred = '';
  }
  const bounded = Array.from(inferred).slice(0, 120).join('');
  return bounded || Array.from(url.hostname).slice(0, 120).join('');
}

@Injectable()
export class WatchlistService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(roomId: string, userId: string) {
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

      const items = await tx
        .select({
          id: roomWatchlistItems.id,
          roomId: roomWatchlistItems.roomId,
          sourceUrl: roomWatchlistItems.sourceUrl,
          title: roomWatchlistItems.title,
          addedByUserId: roomWatchlistItems.addedByUserId,
          addedAt: roomWatchlistItems.addedAt,
        })
        .from(roomWatchlistItems)
        .where(eq(roomWatchlistItems.roomId, roomId))
        .orderBy(asc(roomWatchlistItems.addedAt), asc(roomWatchlistItems.id));

      return { items: items.map(view) };
    });
  }

  async add(roomId: string, userId: string, input: CreateWatchlistItemInput) {
    this.rateLimiter.consume(
      'room-watchlist-add',
      userId,
      WATCHLIST_ADDITIONS_PER_USER_PER_HOUR,
      60 * 60 * 1_000,
    );
    const sourceUrl = validateSourceUrl(input.sourceUrl);
    const url = new URL(sourceUrl);
    const title = cleanTitle(input.title, url);

    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      const [count] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(roomWatchlistItems)
        .where(eq(roomWatchlistItems.roomId, roomId));
      if ((count?.count ?? 0) >= MAX_WATCHLIST_ITEMS_PER_ROOM) {
        throw new ConflictException('The room watchlist is full. Remove an item before adding another.');
      }

      const [item] = await tx
        .insert(roomWatchlistItems)
        .values({ roomId, sourceUrl, title, addedByUserId: userId })
        .returning({
          id: roomWatchlistItems.id,
          roomId: roomWatchlistItems.roomId,
          sourceUrl: roomWatchlistItems.sourceUrl,
          title: roomWatchlistItems.title,
          addedByUserId: roomWatchlistItems.addedByUserId,
          addedAt: roomWatchlistItems.addedAt,
        });
      if (!item) throw new Error('Watchlist item insert did not return a row.');
      return { item: view(item) };
    });
  }

  async remove(roomId: string, itemId: string, userId: string): Promise<{ removed: true }> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Watchlist item not found.');

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Watchlist item not found.');

      const [item] = await tx
        .select({ addedByUserId: roomWatchlistItems.addedByUserId })
        .from(roomWatchlistItems)
        .where(and(eq(roomWatchlistItems.roomId, roomId), eq(roomWatchlistItems.id, itemId)))
        .for('update')
        .limit(1);
      if (!item || (room.ownerId !== userId && item.addedByUserId !== userId)) {
        throw new NotFoundException('Watchlist item not found.');
      }

      await tx
        .delete(roomWatchlistItems)
        .where(and(eq(roomWatchlistItems.roomId, roomId), eq(roomWatchlistItems.id, itemId)));
    });
    return { removed: true };
  }
}
