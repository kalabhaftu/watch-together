import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import {
  profiles,
  roomMembers,
  roomTargetedInvitations,
  rooms,
  userNotificationPreferences,
  userNotifications,
  users,
} from '../database/schema.js';
import {
  serializeNotification,
  type NotificationActor,
  type NotificationItem,
  type NotificationPreferences,
  type NotificationRow,
} from './notification.contracts.js';
import { visibleNotificationKinds } from './screening-notification-visibility.js';

const PAGE_SIZE = 20;
const MAX_PAGES = 100;
const MAX_SAFE_COUNT = Number.MAX_SAFE_INTEGER;

@Injectable()
export class NotificationsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(userId: string, page: number, includeScreenings = false, includeCalls = false, includeMedia = false, includeSecurity = false) {
    const db = this.database.db;
    const offset = (page - 1) * PAGE_SIZE;
    const [totalRow] = await db
      .select({ count: sql<string>`count(*)::text` })
      .from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), visibleNotificationKinds(includeScreenings, includeCalls, includeMedia, includeSecurity)));
    const [unreadRow] = await db
      .select({ count: sql<string>`coalesce(sum(${userNotifications.unreadCount}), 0)::text` })
      .from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.readAt), visibleNotificationKinds(includeScreenings, includeCalls, includeMedia, includeSecurity)));
    const rows = await db
      .select()
      .from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), visibleNotificationKinds(includeScreenings, includeCalls, includeMedia, includeSecurity)))
      .orderBy(desc(userNotifications.updatedAt), desc(userNotifications.id))
      .limit(PAGE_SIZE)
      .offset(offset);
    const actors = await this.actorsFor(rows);
    const resourceNames = await this.resourceNamesFor(userId, rows);
    const totalItems = safeCount(totalRow?.count);
    return {
      page,
      totalPages: Math.min(MAX_PAGES, Math.ceil(totalItems / PAGE_SIZE)),
      unreadCount: safeCount(unreadRow?.count),
      items: rows.map((row) => serializeNotification(
        row,
        actors.get(row.actorId ?? '') ?? null,
        resourceNames.get(`${row.kind}:${row.resourceId}`) ?? null,
      )),
    };
  }

  async markRead(userId: string, notificationId: string): Promise<{ notification: NotificationItem }> {
    await this.rateLimiter.consumeShared('notification-read', userId, 120, 60_000);
    const [row] = await this.database.db
      .update(userNotifications)
      .set({
        readAt: sql<Date>`coalesce(${userNotifications.readAt}, now())`,
        unreadCount: 0,
      })
      .where(and(eq(userNotifications.id, notificationId), eq(userNotifications.userId, userId), visibleNotificationKinds(true, true, true, true)))
      .returning();
    if (!row) throw new NotFoundException('Notification not found.');
    const actors = await this.actorsFor([row]);
    const resourceNames = await this.resourceNamesFor(userId, [row]);
    return {
      notification: serializeNotification(
        row,
        actors.get(row.actorId ?? '') ?? null,
        resourceNames.get(`${row.kind}:${row.resourceId}`) ?? null,
      ),
    };
  }

  async markAllRead(userId: string, includeScreenings = false, includeCalls = false, includeMedia = false, includeSecurity = false): Promise<{ updatedCount: number }> {
    await this.rateLimiter.consumeShared('notification-read-all', userId, 20, 60_000);
    const updated = await this.database.db
      .update(userNotifications)
      .set({ readAt: new Date(), unreadCount: 0 })
      .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.readAt), visibleNotificationKinds(includeScreenings, includeCalls, includeMedia, includeSecurity)))
      .returning({ id: userNotifications.id });
    return { updatedCount: updated.length };
  }

  async preferences(userId: string): Promise<{ preferences: NotificationPreferences }> {
    const [row] = await this.database.db
      .select({
        friendRequests: userNotificationPreferences.friendRequestsEnabled,
        directMessages: userNotificationPreferences.directMessagesEnabled,
        roomMentions: userNotificationPreferences.roomMentionsEnabled,
        roomInvitations: userNotificationPreferences.roomInvitationsEnabled,
      })
      .from(userNotificationPreferences)
      .where(eq(userNotificationPreferences.userId, userId))
      .limit(1);
    return {
      preferences: {
        friendRequests: row?.friendRequests ?? true,
        directMessages: row?.directMessages ?? true,
        roomMentions: row?.roomMentions ?? true,
        roomInvitations: row?.roomInvitations ?? true,
      },
    };
  }

  async updatePreferences(
    userId: string,
    changes: Partial<NotificationPreferences>,
  ): Promise<{ preferences: NotificationPreferences }> {
    await this.rateLimiter.consumeShared('notification-preferences-update', userId, 20, 60 * 60_000);
    const now = new Date();
    const initialValues = {
      userId,
      friendRequestsEnabled: changes.friendRequests ?? true,
      directMessagesEnabled: changes.directMessages ?? true,
      roomMentionsEnabled: changes.roomMentions ?? true,
      roomInvitationsEnabled: changes.roomInvitations ?? true,
      updatedAt: now,
    };
    const updateValues: {
      friendRequestsEnabled?: boolean;
      directMessagesEnabled?: boolean;
      roomMentionsEnabled?: boolean;
      roomInvitationsEnabled?: boolean;
      updatedAt: Date;
    } = { updatedAt: now };
    if (changes.friendRequests !== undefined) updateValues.friendRequestsEnabled = changes.friendRequests;
    if (changes.directMessages !== undefined) updateValues.directMessagesEnabled = changes.directMessages;
    if (changes.roomMentions !== undefined) updateValues.roomMentionsEnabled = changes.roomMentions;
    if (changes.roomInvitations !== undefined) updateValues.roomInvitationsEnabled = changes.roomInvitations;

    await this.database.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');

      await tx
        .insert(userNotificationPreferences)
        .values(initialValues)
        .onConflictDoUpdate({ target: userNotificationPreferences.userId, set: updateValues });
    });
    return this.preferences(userId);
  }

  private async actorsFor(rows: NotificationRow[]): Promise<Map<string, NotificationActor>> {
    const actorIds = [...new Set(rows.flatMap((row) => row.actorId ? [row.actorId] : []))];
    if (actorIds.length === 0) return new Map();
    const actors = await this.database.db
      .select({ id: users.id, username: profiles.username, displayName: profiles.displayName })
      .from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .where(inArray(users.id, actorIds));
    return new Map(actors.map((actor) => [actor.id, actor]));
  }

  private async resourceNamesFor(userId: string, rows: NotificationRow[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    const roomIds = [...new Set(rows
      .filter((row) => row.kind === 'room_mention')
      .map((row) => row.resourceId))];
    const invitationIds = [...new Set(rows
      .filter((row) => row.kind === 'room_invitation')
      .map((row) => row.resourceId))];
    const screeningRoomIds = [...new Set(rows
      .filter((row) => row.kind === 'screening_reminder')
      .map((row) => row.resourceId))];

    if (screeningRoomIds.length > 0) {
      const screeningRooms = await this.database.db
        .select({ id: rooms.id, name: rooms.name })
        .from(rooms)
        .innerJoin(roomMembers, eq(roomMembers.roomId, rooms.id))
        .where(and(eq(roomMembers.userId, userId), inArray(rooms.id, screeningRoomIds)));
      for (const room of screeningRooms) names.set(`screening_reminder:${room.id}`, room.name);
    }

    if (roomIds.length > 0) {
      const roomNames = await this.database.db
        .select({ id: rooms.id, name: rooms.name })
        .from(rooms)
        .where(inArray(rooms.id, roomIds));
      for (const room of roomNames) names.set(`room_mention:${room.id}`, room.name);
    }

    if (invitationIds.length > 0) {
      const invitationNames = await this.database.db
        .select({ id: roomTargetedInvitations.id, name: rooms.name })
        .from(roomTargetedInvitations)
        .innerJoin(rooms, eq(rooms.id, roomTargetedInvitations.roomId))
        .where(and(
          eq(roomTargetedInvitations.inviteeId, userId),
          inArray(roomTargetedInvitations.id, invitationIds),
        ));
      for (const invitation of invitationNames) {
        names.set(`room_invitation:${invitation.id}`, invitation.name);
      }
    }

    return names;
  }
}

function safeCount(value: string | undefined): number {
  if (!value || !/^\d+$/.test(value)) return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? Math.min(parsed, MAX_SAFE_COUNT) : MAX_SAFE_COUNT;
}
