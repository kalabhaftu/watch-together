import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { profiles, roomMembers, roomPlayback, roomQueueItems, rooms } from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';

const MAX_REVISION = 2_147_483_646;
const MAX_QUEUE_LENGTH = 100;
const MAX_POSITION_MS = 7 * 24 * 60 * 60 * 1_000;
const MIN_PLAYBACK_RATE = 0.25;
const MAX_PLAYBACK_RATE = 2;
const MAX_SOURCE_URL_BYTES = 2_048;
const MAX_TITLE_BYTES = 480;

export type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  sourceUrl: string;
  title: string;
  positionMs: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  currentQueueItemId: string | null;
  updatedAt: Date;
};

export type QueueItemView = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: Date;
  addedByUserId: string;
};

export type QueueState = {
  items: QueueItemView[];
  revision: number;
  currentQueueItemId: string | null;
};

export type PlaybackCommand =
  | { expectedRevision: number; command: 'load'; sourceUrl: string; title: string }
  | { expectedRevision: number; command: 'play' }
  | { expectedRevision: number; command: 'pause' }
  | { expectedRevision: number; command: 'seek'; positionMs: number }
  | { expectedRevision: number; command: 'rate'; playbackRate: number }
  | { expectedRevision: number; command: 'loop'; loop: boolean };

type RoomLock = { id: string; ownerId: string; queueRevision: number };

function validateSourceUrl(value: string): string {
  if (Buffer.byteLength(value, 'utf8') > MAX_SOURCE_URL_BYTES || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new BadRequestException('Source URL is invalid.');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException('Source URL must be an absolute HTTPS URL.');
  }

  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const allowedProtocol = url.protocol === 'https:' ||
    (process.env.NODE_ENV === 'development' && localHost && url.protocol === 'http:');
  if (!allowedProtocol || !url.hostname || url.username || url.password) {
    throw new BadRequestException('Source URL must use HTTPS. Local HTTP URLs are allowed only in development.');
  }
  return url.toString();
}

function cleanTitle(value: string | undefined, url: URL): string {
  let title = value?.replace(/[\u0000-\u001f\u007f]/g, '').trim() ?? '';
  if (!title) {
    const finalPathPart = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
    try {
      title = decodeURIComponent(finalPathPart).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[-_]+/g, ' ').trim();
    } catch {
      title = '';
    }
    if (!title) title = url.hostname;
  }
  if (Array.from(title).length > 120 || Buffer.byteLength(title, 'utf8') > MAX_TITLE_BYTES) {
    throw new BadRequestException('Title must not exceed 120 characters.');
  }
  return title;
}

function validateRevision(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_REVISION) {
    throw new BadRequestException('expectedRevision must be a non-negative integer.');
  }
}

function nextRevision(currentRevision: number): number {
  if (currentRevision >= MAX_REVISION) {
    throw new ConflictException({ code: 'REVISION_LIMIT_REACHED', message: 'This room needs a new playback session.' });
  }
  return currentRevision + 1;
}

function assertExpectedRevision(expected: number, actual: number): void {
  validateRevision(expected);
  if (expected !== actual) {
    throw new ConflictException({
      code: 'REVISION_CONFLICT',
      message: 'Playback changed. Refresh the room and try again.',
      currentRevision: actual,
    });
  }
}

function assertExpectedQueueRevision(expected: number, actual: number): void {
  validateRevision(expected);
  if (expected !== actual) {
    throw new ConflictException({
      code: 'QUEUE_REVISION_CONFLICT',
      message: 'The queue changed. Refresh it and try again.',
      currentRevision: actual,
    });
  }
}

function playbackView(row: typeof roomPlayback.$inferSelect): PlaybackSnapshot {
  return {
    roomId: row.roomId,
    revision: row.revision,
    sourceUrl: row.sourceUrl,
    title: row.title,
    positionMs: row.positionMs,
    isPlaying: row.isPlaying,
    playbackRate: row.playbackRate,
    loop: row.loop,
    currentQueueItemId: row.currentQueueItemId,
    updatedAt: row.updatedAt,
  };
}

function queueItemView(row: typeof roomQueueItems.$inferSelect): QueueItemView {
  return {
    id: row.id,
    roomId: row.roomId,
    sourceUrl: row.sourceUrl,
    title: row.title,
    position: row.position,
    addedAt: row.addedAt,
    addedByUserId: row.addedByUserId,
  };
}

async function readPlayback(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
): Promise<PlaybackSnapshot | null> {
  const [row] = await query.select().from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1);
  return row ? playbackView(row) : null;
}

async function readQueueState(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  queueRevision: number,
): Promise<QueueState> {
  const rows = await query
    .select()
    .from(roomQueueItems)
    .where(eq(roomQueueItems.roomId, roomId))
    .orderBy(asc(roomQueueItems.position));
  const playback = await readPlayback(query, roomId);
  return {
    items: rows.map(queueItemView),
    revision: queueRevision,
    currentQueueItemId: playback?.currentQueueItemId ?? null,
  };
}

async function reorderQueue(
  query: Pick<ApplicationDatabase, 'execute'>,
  roomId: string,
  itemIds: string[],
): Promise<void> {
  if (itemIds.length === 0) return;
  // Shift to a disjoint range first, then assign contiguous positions without unique-index collisions.
  await query.execute(sql`UPDATE room_queue_items SET position = position + 1000 WHERE room_id = ${roomId}`);
  const cases = itemIds.map((id, position) => sql`WHEN ${id}::uuid THEN ${position}`);
  await query.execute(sql`
    UPDATE room_queue_items
    SET position = CASE id ${sql.join(cases, sql` `)} END
    WHERE room_id = ${roomId}
  `);
}

@Injectable()
export class PlaybackService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
  ) {}

  async getPlayback(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'share');
      return { playback: await readPlayback(tx, room.id), serverTime: new Date() };
    });
  }

  async getQueue(roomId: string, userId: string): Promise<QueueState> {
    return this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'share');
      return readQueueState(tx, room.id, room.queueRevision);
    });
  }

  async streamState(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'share');
      return {
        ...await readQueueState(tx, room.id, room.queueRevision),
        playback: await readPlayback(tx, room.id),
        serverTime: new Date(),
      };
    });
  }

  async revalidateMembership(roomId: string, userId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      await this.roomAccess(tx, roomId, userId, 'share');
    });
  }

  async command(roomId: string, userId: string, command: PlaybackCommand) {
    validateRevision(command.expectedRevision);
    let loadedSource: { sourceUrl: string; title: string } | null = null;
    if (command.command === 'load') {
      const url = new URL(validateSourceUrl(command.sourceUrl));
      loadedSource = { sourceUrl: url.toString(), title: cleanTitle(command.title, url) };
    }
    if (command.command === 'seek' && (!Number.isSafeInteger(command.positionMs) || command.positionMs < 0 || command.positionMs > MAX_POSITION_MS)) {
      throw new BadRequestException('positionMs must be a finite integer from 0 to 604800000.');
    }
    if (command.command === 'rate' && (!Number.isFinite(command.playbackRate) || command.playbackRate < MIN_PLAYBACK_RATE || command.playbackRate > MAX_PLAYBACK_RATE)) {
      throw new BadRequestException('playbackRate must be from 0.25 to 2.');
    }

    const playback = await this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'update');
      this.assertOwner(room, userId);
      const current = await readPlayback(tx, roomId);
      assertExpectedRevision(command.expectedRevision, current?.revision ?? 0);

      if (command.command !== 'load' && !current) {
        throw new ConflictException({ code: 'PLAYBACK_NOT_INITIALIZED', message: 'Load a source before controlling playback.' });
      }
      const revision = nextRevision(current?.revision ?? 0);
      const updatedAt = new Date();
      let row: typeof roomPlayback.$inferSelect | undefined;
      if (current) {
        const values: Partial<typeof roomPlayback.$inferInsert> = { revision, updatedAt };
        switch (command.command) {
          case 'load':
            values.sourceUrl = loadedSource!.sourceUrl;
            values.title = loadedSource!.title;
            values.positionMs = 0;
            values.isPlaying = false;
            values.playbackRate = 1;
            values.loop = false;
            values.currentQueueItemId = null;
            break;
          case 'play':
            values.isPlaying = true;
            break;
          case 'pause':
            values.isPlaying = false;
            break;
          case 'seek':
            values.positionMs = command.positionMs;
            break;
          case 'rate':
            values.playbackRate = command.playbackRate;
            break;
          case 'loop':
            values.loop = command.loop;
            break;
        }
        [row] = await tx.update(roomPlayback).set(values).where(eq(roomPlayback.roomId, roomId)).returning();
      } else {
        [row] = await tx.insert(roomPlayback).values({
          roomId,
          revision,
          sourceUrl: loadedSource!.sourceUrl,
          title: loadedSource!.title,
          positionMs: 0,
          isPlaying: false,
          playbackRate: 1,
          loop: false,
          currentQueueItemId: null,
          updatedAt,
        }).returning();
      }
      if (!row) throw new Error('Playback update did not return a snapshot');
      return playbackView(row);
    });

    const serverTime = new Date();
    this.events.publishSnapshot(roomId, playback, serverTime);
    return { playback, serverTime };
  }

  async addQueueItem(roomId: string, userId: string, sourceUrlValue: string, titleValue?: string) {
    const url = new URL(validateSourceUrl(sourceUrlValue));
    const title = cleanTitle(titleValue, url);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'update');
      this.assertOwner(room, userId);
      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId));
      if ((count?.value ?? 0) >= MAX_QUEUE_LENGTH) {
        throw new ConflictException({ code: 'QUEUE_LIMIT_REACHED', message: 'The room queue is full.' });
      }

      const [row] = await tx
        .insert(roomQueueItems)
        .values({ roomId, sourceUrl: url.toString(), title, position: count?.value ?? 0, addedByUserId: userId })
        .returning();
      if (!row) throw new Error('Queue insertion did not return an item');
      const revision = await this.bumpQueueRevision(tx, room);
      const queue = await readQueueState(tx, roomId, revision);
      return { item: queueItemView(row), queue };
    });

    this.events.publishQueue(roomId, result.queue);
    return { item: result.item, revision: result.queue.revision };
  }

  async removeQueueItem(roomId: string, userId: string, itemId: string, expectedQueueRevision: number): Promise<QueueState> {
    validateRevision(expectedQueueRevision);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'update');
      this.assertOwner(room, userId);
      assertExpectedQueueRevision(expectedQueueRevision, room.queueRevision);
      const [item] = await tx
        .select({ id: roomQueueItems.id })
        .from(roomQueueItems)
        .where(and(eq(roomQueueItems.id, itemId), eq(roomQueueItems.roomId, roomId)))
        .limit(1);
      if (!item) throw new NotFoundException('Queue item not found.');

      const [currentPlayback] = await tx
        .select()
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .limit(1);
      let playback: PlaybackSnapshot | null = currentPlayback ? playbackView(currentPlayback) : null;
      if (playback?.currentQueueItemId === itemId) {
        const revision = nextRevision(playback.revision);
        const [row] = await tx
          .update(roomPlayback)
          .set({ currentQueueItemId: null, revision, updatedAt: new Date() })
          .where(eq(roomPlayback.roomId, roomId))
          .returning();
        if (!row) throw new Error('Playback update did not return a snapshot');
        playback = playbackView(row);
      }

      await tx.delete(roomQueueItems).where(eq(roomQueueItems.id, itemId));
      const remaining = await tx
        .select({ id: roomQueueItems.id })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId))
        .orderBy(asc(roomQueueItems.position));
      await reorderQueue(tx, roomId, remaining.map((row) => row.id));
      const revision = await this.bumpQueueRevision(tx, room);
      const queue = await readQueueState(tx, roomId, revision);
      return { queue, playback };
    });

    this.events.publishQueue(roomId, result.queue);
    if (result.playback) this.events.publishSnapshot(roomId, result.playback, new Date());
    return result.queue;
  }

  async moveQueueItem(
    roomId: string,
    userId: string,
    itemId: string,
    direction: 'up' | 'down',
    expectedQueueRevision: number,
  ): Promise<QueueState> {
    validateRevision(expectedQueueRevision);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'update');
      this.assertOwner(room, userId);
      assertExpectedQueueRevision(expectedQueueRevision, room.queueRevision);
      const items = await tx
        .select({ id: roomQueueItems.id })
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId))
        .orderBy(asc(roomQueueItems.position));
      const itemIds = items.map((row) => row.id);
      const index = itemIds.indexOf(itemId);
      if (index < 0) throw new NotFoundException('Queue item not found.');
      const target = index + (direction === 'up' ? -1 : 1);
      if (target < 0 || target >= itemIds.length) {
        return { queue: await readQueueState(tx, roomId, room.queueRevision), changed: false };
      }

      [itemIds[index], itemIds[target]] = [itemIds[target]!, itemIds[index]!];
      await reorderQueue(tx, roomId, itemIds);
      const revision = await this.bumpQueueRevision(tx, room);
      return { queue: await readQueueState(tx, roomId, revision), changed: true };
    });

    if (result.changed) this.events.publishQueue(roomId, result.queue);
    return result.queue;
  }

  async nextQueueItem(roomId: string, userId: string, expectedRevision: number) {
    validateRevision(expectedRevision);
    const playback = await this.database.db.transaction(async (tx) => {
      const room = await this.roomAccess(tx, roomId, userId, 'update');
      this.assertOwner(room, userId);
      const current = await readPlayback(tx, roomId);
      assertExpectedRevision(expectedRevision, current?.revision ?? 0);
      const items = await tx
        .select()
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId))
        .orderBy(asc(roomQueueItems.position));
      if (items.length === 0) throw new ConflictException({ code: 'QUEUE_EMPTY', message: 'The room queue is empty.' });

      const currentIndex = current?.currentQueueItemId
        ? items.findIndex((item) => item.id === current.currentQueueItemId)
        : -1;
      const nextItem = items[currentIndex + 1];
      if (!nextItem) throw new ConflictException({ code: 'NO_NEXT_ITEM', message: 'There is no next queue item.' });

      const revision = nextRevision(current?.revision ?? 0);
      const updatedAt = new Date();
      const values = {
        roomId,
        revision,
        sourceUrl: nextItem.sourceUrl,
        title: nextItem.title,
        positionMs: 0,
        isPlaying: true,
        playbackRate: current?.playbackRate ?? 1,
        loop: current?.loop ?? false,
        currentQueueItemId: nextItem.id,
        updatedAt,
      };
      const [row] = current
        ? await tx.update(roomPlayback).set(values).where(eq(roomPlayback.roomId, roomId)).returning()
        : await tx.insert(roomPlayback).values(values).returning();
      if (!row) throw new Error('Playback update did not return a snapshot');
      return playbackView(row);
    });

    const serverTime = new Date();
    this.events.publishSnapshot(roomId, playback, serverTime);
    return { playback, serverTime };
  }

  private async roomAccess(
    query: Pick<ApplicationDatabase, 'select'>,
    roomId: string,
    userId: string,
    lock: 'share' | 'update',
  ): Promise<RoomLock> {
    const [room] = await query
      .select({ id: rooms.id, ownerId: rooms.ownerId, queueRevision: rooms.queueRevision })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .for(lock)
      .limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    const [membership] = await query
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room not found.');
    return room;
  }

  private assertOwner(room: RoomLock, userId: string): void {
    if (room.ownerId !== userId) {
      throw new ForbiddenException('Only the room owner can control playback.');
    }
  }

  private async bumpQueueRevision(tx: Pick<ApplicationDatabase, 'update'>, room: RoomLock): Promise<number> {
    if (room.queueRevision >= MAX_REVISION) {
      throw new ConflictException({ code: 'QUEUE_REVISION_LIMIT_REACHED', message: 'This room needs a new queue.' });
    }
    const next = room.queueRevision + 1;
    await tx.update(rooms).set({ queueRevision: next, updatedAt: new Date() }).where(eq(rooms.id, room.id));
    return next;
  }
}
