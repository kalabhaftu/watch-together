import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, asc, desc, eq, gte, gt, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { createOpaqueToken, hashOpaqueToken } from '../auth/crypto.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { profiles, roomInvites, roomMembers, roomMessages, rooms, users } from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';

const MAX_ROOMS_PER_OWNER = 20;
const MAX_ROOM_MEMBERS = 50;
const MAX_ROOM_MEMBERSHIPS_PER_USER = 100;
const MAX_ACTIVE_INVITES_PER_ROOM = 50;
const DEFAULT_INVITE_EXPIRY_MINUTES = 24 * 60;
const DEFAULT_INVITE_MAX_USES = 5;
const MAX_TRACKED_INVITE_OWNERS = 8_192;
const INVITE_CREATIONS_PER_OWNER_PER_HOUR = 30;
export const MAX_ROOM_MESSAGE_LENGTH = 2_000;
const ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;

type InviteCreationBucket = { count: number; resetsAt: number };

export type RoomRole = 'owner' | 'member';

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Date;
  memberCount: number;
  role: RoomRole;
};

export type RoomMemberView = {
  userId: string;
  username: string;
  displayName: string;
  role: RoomRole;
  joinedAt: Date;
};

export type RoomDetail = RoomSummary & { members: RoomMemberView[] };

export type CreateRoomInput = { name: string };
export type CreateInviteInput = { expiresInMinutes?: number; maxUses?: number };
export type RoomMessageView = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: Date;
};
export type RoomMessagePage = { messages: RoomMessageView[]; nextCursor: string | null; latestCursor: string };
export type RoomMessagePageInput = { cursor?: string; after?: string; limit: number };

type MessageCursor = { roomId: string; sequence: number };

function encodeMessageCursor(roomId: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ roomId, sequence }), 'utf8').toString('base64url');
}

function encodeStartMessageCursor(roomId: string): string {
  return encodeMessageCursor(roomId, 0);
}

function decodeMessageCursor(value: string, roomId: string, allowStart = false): MessageCursor {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new BadRequestException('Message cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid cursor');
    const cursor = parsed as { roomId?: unknown; sequence?: unknown };
    if (
      typeof cursor.roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.roomId) ||
      cursor.roomId.toLowerCase() !== roomId ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 0 ||
      (!allowStart && cursor.sequence === 0)
    ) {
      throw new Error('invalid cursor sequence');
    }
    return { roomId: cursor.roomId.toLowerCase(), sequence: cursor.sequence };
  } catch {
    throw new BadRequestException('Message cursor is invalid.');
  }
}

function validateMessageContent(content: string): void {
  const characterCount = Array.from(content).length;
  if (
    !content.trim() ||
    content.includes('\u0000') ||
    characterCount > MAX_ROOM_MESSAGE_LENGTH
  ) {
    throw new BadRequestException(`Message content must contain 1–${MAX_ROOM_MESSAGE_LENGTH} characters.`);
  }
}

function inviteWebUrl(): URL {
  const configured = process.env.WEB_URL;
  if (!configured) throw new ServiceUnavailableException('Invite links are not configured.');

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new ServiceUnavailableException('Invite links are not configured.');
  }

  const development = process.env.NODE_ENV === 'development';
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(development && localHost && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new ServiceUnavailableException('Invite links are not configured.');
  }
  return url;
}

async function roomSummaryWith(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  role: RoomRole,
): Promise<RoomSummary> {
  const [room] = await query
    .select({
      id: rooms.id,
      name: rooms.name,
      ownerId: rooms.ownerId,
      createdAt: rooms.createdAt,
      memberCount: sql<number>`(SELECT count(*)::int FROM room_members counted WHERE counted.room_id = ${rooms.id})`,
    })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .limit(1);

  if (!room) throw new NotFoundException('Room not found.');
  return { ...room, role };
}

@Injectable()
export class RoomsService {
  private readonly inviteCreationBuckets = new Map<string, InviteCreationBucket>();

  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async listMessages(roomId: string, userId: string, input: RoomMessagePageInput): Promise<RoomMessagePage> {
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    if (input.cursor !== undefined && input.after !== undefined) {
      throw new BadRequestException('Use either cursor or after, not both.');
    }
    const isAfterPage = input.after !== undefined;
    const cursorValue = isAfterPage ? input.after : input.cursor;
    const cursor = cursorValue === undefined ? undefined : decodeMessageCursor(cursorValue, roomId, isAfterPage);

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

      const [latest] = await tx
        .select({ sequence: roomMessages.sequence })
        .from(roomMessages)
        .where(eq(roomMessages.roomId, roomId))
        .orderBy(desc(roomMessages.sequence))
        .limit(1);
      const latestCursor = latest
        ? encodeMessageCursor(roomId, latest.sequence)
        : encodeStartMessageCursor(roomId);

      const predicates = [
        eq(roomMessages.roomId, roomId),
        sql`NOT EXISTS (
          SELECT 1 FROM user_blocks hidden_pair
          WHERE (hidden_pair.blocker_id = ${userId} AND hidden_pair.blocked_id = ${roomMessages.userId})
             OR (hidden_pair.blocker_id = ${roomMessages.userId} AND hidden_pair.blocked_id = ${userId})
        )`,
      ];
      if (cursor !== undefined && !(isAfterPage && cursor.sequence === 0)) {
        predicates.push(isAfterPage
          ? gt(roomMessages.sequence, cursor.sequence)
          : lt(roomMessages.sequence, cursor.sequence));
      }
      const rows = await tx
        .select({
          id: roomMessages.id,
          roomId: roomMessages.roomId,
          sequence: roomMessages.sequence,
          content: roomMessages.content,
          createdAt: roomMessages.createdAt,
          sender: {
            userId: profiles.userId,
            username: profiles.username,
            displayName: profiles.displayName,
          },
        })
        .from(roomMessages)
        .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
        .where(and(...predicates))
        .orderBy(
          isAfterPage ? asc(roomMessages.sequence) : desc(roomMessages.sequence),
        )
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const messages = pageRows as RoomMessageView[];
      const lastRow = pageRows.at(-1);
      return {
        messages,
        nextCursor: hasMore && lastRow ? encodeMessageCursor(roomId, lastRow.sequence) : null,
        latestCursor,
      };
    });
  }

  async postMessage(roomId: string, userId: string, content: string): Promise<RoomMessageView> {
    validateMessageContent(content);
    this.rateLimiter.consume('room-message-post', userId, ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE, 60_000);

    const [precheckedMembership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!precheckedMembership) throw new NotFoundException('Room not found.');

    const message = await this.database.db.transaction(async (tx) => {
      // The update is the first room lock: it serializes post order and conflicts with join/leave room locks.
      const [allocation] = await tx
        .update(rooms)
        .set({ messageSequence: sql`${rooms.messageSequence} + 1` })
        .where(and(eq(rooms.id, roomId), lt(rooms.messageSequence, Number.MAX_SAFE_INTEGER)))
        .returning({ sequence: rooms.messageSequence });
      if (!allocation) {
        const [existingRoom] = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update')
          .limit(1);
        if (!existingRoom) throw new NotFoundException('Room not found.');
        const [membership] = await tx
          .select({ userId: roomMembers.userId })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!membership) throw new NotFoundException('Room not found.');
        throw new ConflictException({
          code: 'ROOM_MESSAGE_SEQUENCE_LIMIT_REACHED',
          message: 'This room has reached its message limit.',
        });
      }

      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      const createdAt = new Date();
      const [row] = await tx
        .insert(roomMessages)
        .values({ roomId, userId, sequence: allocation.sequence, content, createdAt })
        .returning({
          id: roomMessages.id,
          roomId: roomMessages.roomId,
          sequence: roomMessages.sequence,
          content: roomMessages.content,
          createdAt: roomMessages.createdAt,
        });
      if (!row) throw new Error('Message creation did not return a message');

      const [sender] = await tx
        .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      if (!sender) throw new NotFoundException('Room not found.');

      return { ...row, sender };
    });
    this.events.publishMessages(roomId, message.sequence);
    return message;
  }

  async listForUser(userId: string): Promise<RoomSummary[]> {
    return this.database.db
      .select({
        id: rooms.id,
        name: rooms.name,
        ownerId: rooms.ownerId,
        createdAt: rooms.createdAt,
        memberCount: sql<number>`(SELECT count(*)::int FROM room_members counted WHERE counted.room_id = ${rooms.id})`,
        role: roomMembers.role,
      })
      .from(roomMembers)
      .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
      .where(eq(roomMembers.userId, userId))
      .orderBy(desc(rooms.createdAt), desc(rooms.id));
  }

  async create(userId: string, input: CreateRoomInput): Promise<RoomSummary> {
    const name = input.name.trim();
    if (!name || Array.from(name).length > 80 || Buffer.byteLength(name, 'utf8') > 320) {
      throw new BadRequestException('Room name must be 1–80 characters.');
    }
    return this.database.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!owner) throw new NotFoundException('Account not found.');

      const [memberships] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId));
      if ((memberships?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
        throw new ConflictException({
          code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
          message: 'You have reached the room membership limit.',
        });
      }

      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(rooms)
        .where(eq(rooms.ownerId, userId));
      if ((count?.value ?? 0) >= MAX_ROOMS_PER_OWNER) {
        throw new ConflictException({ code: 'ROOM_LIMIT_REACHED', message: 'You have reached the room limit.' });
      }

      const [room] = await tx
        .insert(rooms)
        .values({ ownerId: userId, name })
        .returning({ id: rooms.id });
      if (!room) throw new Error('Room creation did not return an identifier');

      await tx.insert(roomMembers).values({ roomId: room.id, userId, role: 'owner' });
      return roomSummaryWith(tx, room.id, 'owner');
    });
  }

  async getForUser(roomId: string, userId: string): Promise<RoomDetail> {
    return this.database.db.transaction(async (tx) => {
      // Lock room first, matching join/leave mutations and preventing a membership TOCTOU read.
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('share')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');

      const [access] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!access) throw new NotFoundException('Room not found.');

      const summary = await roomSummaryWith(tx, roomId, access.role);
      const members = await tx
        .select({
          userId: roomMembers.userId,
          username: profiles.username,
          displayName: profiles.displayName,
          role: roomMembers.role,
          joinedAt: roomMembers.joinedAt,
        })
        .from(roomMembers)
        .innerJoin(profiles, eq(profiles.userId, roomMembers.userId))
        .where(eq(roomMembers.roomId, roomId))
        .orderBy(roomMembers.joinedAt, roomMembers.userId);

      return { ...summary, members };
    });
  }

  async createInvite(roomId: string, userId: string, input: CreateInviteInput) {
    const webUrl = inviteWebUrl();
    const rawToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresInMinutes = input.expiresInMinutes ?? DEFAULT_INVITE_EXPIRY_MINUTES;
    const maxUses = input.maxUses ?? DEFAULT_INVITE_MAX_USES;
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 1 || expiresInMinutes > 7 * 24 * 60) {
      throw new BadRequestException('Invite expiry must be from 1 minute to 7 days.');
    }
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50) {
      throw new BadRequestException('Invite use limit must be from 1 to 50.');
    }
    const invite = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room || room.ownerId !== userId) throw new NotFoundException('Room not found.');

      const now = new Date();
      this.consumeInviteCreation(userId, now.getTime());
      const expiresAt = new Date(now.getTime() + expiresInMinutes * 60_000);
      // No audit consumer exists yet; remove obsolete invite hashes while holding the room lock.
      await tx
        .delete(roomInvites)
        .where(
          and(
            eq(roomInvites.roomId, roomId),
            or(
              lte(roomInvites.expiresAt, now),
              isNotNull(roomInvites.revokedAt),
              gte(roomInvites.uses, roomInvites.maxUses),
            ),
          ),
        );

      const [activeInvites] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomInvites)
        .where(
          and(
            eq(roomInvites.roomId, roomId),
            isNull(roomInvites.revokedAt),
            sql`${roomInvites.expiresAt} > ${now}`,
            sql`${roomInvites.uses} < ${roomInvites.maxUses}`,
          ),
        );
      if ((activeInvites?.value ?? 0) >= MAX_ACTIVE_INVITES_PER_ROOM) {
        throw new ConflictException({
          code: 'INVITE_LIMIT_REACHED',
          message: 'This room has reached its active invite limit.',
        });
      }

      const [created] = await tx
        .insert(roomInvites)
        .values({ roomId, createdBy: userId, tokenHash, expiresAt, maxUses })
        .returning({ id: roomInvites.id, expiresAt: roomInvites.expiresAt });
      if (!created) throw new Error('Invite creation did not return an identifier');
      return created;
    });

    const inviteUrl = new URL('/join', webUrl);
    inviteUrl.hash = `invite=${rawToken}`;
    return {
      invite: {
        id: invite.id,
        expiresAt: invite.expiresAt,
        maxUses,
        uses: 0,
        inviteUrl: inviteUrl.toString(),
      },
    };
  }

  async joinWithInvite(userId: string, token: string): Promise<RoomSummary> {
    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(token);
    } catch {
      throw new NotFoundException('Invite not found or expired.');
    }

    const [candidate] = await this.database.db
      .select({ roomId: roomInvites.roomId })
      .from(roomInvites)
      .where(eq(roomInvites.tokenHash, tokenHash))
      .limit(1);
    if (!candidate) throw new NotFoundException('Invite not found or expired.');

    return this.database.db.transaction(async (tx) => {
      // Room-first lock order matches invite creation/pruning and member leave.
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, candidate.roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Invite not found or expired.');

      const [invite] = await tx
        .select({
          id: roomInvites.id,
          roomId: roomInvites.roomId,
          maxUses: roomInvites.maxUses,
          uses: roomInvites.uses,
          expiresAt: roomInvites.expiresAt,
          revokedAt: roomInvites.revokedAt,
        })
        .from(roomInvites)
        .where(eq(roomInvites.tokenHash, tokenHash))
        .for('update')
        .limit(1);

      if (!invite || invite.roomId !== candidate.roomId) {
        throw new NotFoundException('Invite not found or expired.');
      }

      // An existing member's repeated redemption is idempotent and does not consume another use.
      const [existing] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, invite.roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (existing) return roomSummaryWith(tx, invite.roomId, existing.role);

      const now = new Date();
      if (
        invite.revokedAt ||
        invite.expiresAt <= now ||
        invite.uses >= invite.maxUses
      ) {
        throw new NotFoundException('Invite not found or expired.');
      }

      // Room→invite→user lock order serializes this quota without reversing room/invite locks.
      const [joiningUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!joiningUser) throw new NotFoundException('Account not found.');

      const [membershipCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId));
      if ((membershipCount?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
        throw new ConflictException({
          code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
          message: 'You have reached the room membership limit.',
        });
      }

      const [memberCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, invite.roomId));
      if ((memberCount?.value ?? 0) >= MAX_ROOM_MEMBERS) {
        throw new ConflictException({ code: 'ROOM_FULL', message: 'This room has reached its member limit.' });
      }

      const [membership] = await tx
        .insert(roomMembers)
        .values({ roomId: invite.roomId, userId, role: 'member' })
        .onConflictDoNothing()
        .returning({ userId: roomMembers.userId });

      if (!membership) {
        const [concurrentMembership] = await tx
          .select({ role: roomMembers.role })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, invite.roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!concurrentMembership) throw new NotFoundException('Invite not found or expired.');
        return roomSummaryWith(tx, invite.roomId, concurrentMembership.role);
      }

      const [usedInvite] = await tx
        .update(roomInvites)
        .set({ uses: sql`${roomInvites.uses} + 1` })
        .where(
          and(
            eq(roomInvites.id, invite.id),
            isNull(roomInvites.revokedAt),
            sql`${roomInvites.uses} < ${roomInvites.maxUses}`,
            sql`${roomInvites.expiresAt} > ${new Date()}`,
          ),
        )
        .returning({ id: roomInvites.id });
      if (!usedInvite) throw new NotFoundException('Invite not found or expired.');
      await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, invite.roomId));
      return roomSummaryWith(tx, invite.roomId, 'member');
    });
  }

  async leave(roomId: string, userId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      if (room.ownerId === userId) {
        throw new ConflictException({ code: 'ROOM_OWNER_CANNOT_LEAVE', message: 'The room owner cannot leave.' });
      }

      const [membership] = await tx
        .delete(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .returning({ userId: roomMembers.userId });
      if (!membership) throw new NotFoundException('Room not found.');
      await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, roomId));
    });
    this.events.revokeUser(roomId, userId);
  }

  private consumeInviteCreation(userId: string, now: number): void {
    const existing = this.inviteCreationBuckets.get(userId);
    if (existing && existing.resetsAt > now) {
      if (existing.count >= INVITE_CREATIONS_PER_OWNER_PER_HOUR) {
        throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
      }
      existing.count += 1;
      return;
    }

    if (existing) this.inviteCreationBuckets.delete(userId);
    if (this.inviteCreationBuckets.size >= MAX_TRACKED_INVITE_OWNERS) {
      for (const [owner, bucket] of this.inviteCreationBuckets) {
        if (bucket.resetsAt <= now) this.inviteCreationBuckets.delete(owner);
      }
    }
    if (this.inviteCreationBuckets.size >= MAX_TRACKED_INVITE_OWNERS) {
      throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.inviteCreationBuckets.set(userId, {
      count: 1,
      resetsAt: now + 60 * 60 * 1_000,
    });
  }
}
