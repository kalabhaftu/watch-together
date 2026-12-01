import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { rooms } from './rooms.schema.js';

export const roomTargetedInvitationStatus = pgEnum('room_targeted_invitation_status', [
  'pending',
  'accepted',
  'declined',
  'expired',
  'revoked',
]);

export const roomTargetedInvitations = pgTable(
  'room_targeted_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    inviterId: uuid('inviter_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    inviteeId: uuid('invitee_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: roomTargetedInvitationStatus('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    onePendingPerRoomAndInvitee: uniqueIndex('room_targeted_invitations_pending_unique')
      .on(table.roomId, table.inviteeId)
      .where(sql`${table.status} = 'pending'`),
    inviteeStatusCreated: index('room_targeted_invitations_invitee_status_created_idx')
      .on(table.inviteeId, table.status, table.createdAt),
    roomStatusCreated: index('room_targeted_invitations_room_status_created_idx')
      .on(table.roomId, table.status, table.createdAt),
    notSelf: check(
      'room_targeted_invitations_not_self_check',
      sql`${table.inviterId} <> ${table.inviteeId}`,
    ),
    expiryAfterCreation: check(
      'room_targeted_invitations_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    pendingUnresolved: check(
      'room_targeted_invitations_pending_unresolved_check',
      sql`(${table.status} = 'pending' AND ${table.resolvedAt} IS NULL) OR (${table.status} <> 'pending' AND ${table.resolvedAt} IS NOT NULL)`,
    ),
  }),
);
