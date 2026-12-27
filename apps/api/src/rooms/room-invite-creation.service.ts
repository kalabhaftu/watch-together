import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, gte, isNotNull, isNull, lt, lte, not, or, sql } from 'drizzle-orm';
import { createRoomInviteToken, hashRoomInviteToken } from './room-invite-token.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomInvites, rooms, users } from '../database/schema.js';
import { hasActiveInviteGuests } from './room-invite-guest-query.js';
import { recordRoomActivity } from './room-activity-writer.js';

const MAX_ACTIVE_INVITES_PER_ROOM = 50;
const DEFAULT_INVITE_EXPIRY_MINUTES = 24 * 60;
const DEFAULT_INVITE_MAX_USES = 5;
const INVITE_CREATIONS_PER_OWNER_PER_HOUR = 30;

export type CreateInviteInput = { expiresInMinutes?: number; maxUses?: number; allowGuests?: boolean };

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

@Injectable()
export class RoomInviteCreationService {
  constructor(private readonly database: DatabaseService, private readonly rate: AuthRateLimiter) {}

  async createInvite(roomId: string, userId: string, input: CreateInviteInput) {
    const webUrl = inviteWebUrl();
    const rawToken = createRoomInviteToken();
    const tokenHash = hashRoomInviteToken(rawToken);
    const expiresInMinutes = input.expiresInMinutes ?? DEFAULT_INVITE_EXPIRY_MINUTES;
    const maxUses = input.maxUses ?? DEFAULT_INVITE_MAX_USES;
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 1 || expiresInMinutes > 7 * 24 * 60) {
      throw new BadRequestException('Choose an invite expiry between 1 minute and 7 days.');
    }
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50) {
      throw new BadRequestException('Choose an invite use limit from 1 to 50.');
    }
    await this.rate.consumeShared('room-invite-create', userId, INVITE_CREATIONS_PER_OWNER_PER_HOUR, 60 * 60 * 1_000);
    const invite = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId, locked: rooms.locked, friendsOnly: rooms.friendsOnly })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room || room.ownerId !== userId) throw new NotFoundException('Room not found.');
      if (room.locked) {
        throw new ConflictException({ code: 'ROOM_LOCKED', message: 'Unlock the room before creating invitations.' });
      }
      if (room.friendsOnly && input.allowGuests === true) {
        throw new ConflictException({ code: 'ROOM_FRIENDS_ONLY', message: 'Guest invitations are disabled for friends-only rooms.' });
      }

      const [creator] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!creator || creator.deletedAt) throw new NotFoundException('Account not found.');

      const now = new Date();
      const expiresAt = new Date(now.getTime() + expiresInMinutes * 60_000);
      // Remove obsolete invite hashes while holding the room lock.
      await tx
        .delete(roomInvites)
        .where(
          and(
            eq(roomInvites.roomId, roomId),
            or(
              lte(roomInvites.expiresAt, now),
              isNotNull(roomInvites.revokedAt),
              and(gte(roomInvites.uses, roomInvites.maxUses), not(hasActiveInviteGuests(now))),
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
            or(lt(roomInvites.uses, roomInvites.maxUses), hasActiveInviteGuests(now)),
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
        .values({ roomId, createdBy: userId, tokenHash, expiresAt, maxUses, allowGuests: input.allowGuests ?? !room.friendsOnly })
        .returning({ id: roomInvites.id, expiresAt: roomInvites.expiresAt });
      if (!created) throw new Error('Invite creation did not return an identifier');
      await recordRoomActivity(tx, { roomId, type: 'invite_created', actorId: userId });
      return created;
    });

    const inviteUrl = new URL('/join', webUrl);
    inviteUrl.hash = rawToken;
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

}
