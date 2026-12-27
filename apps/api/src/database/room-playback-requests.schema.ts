import { index, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { rooms } from './rooms.schema.js';

export const roomPlaybackRequests = pgTable('room_playback_requests', {
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  actorKey: varchar('actor_key', { length: 64 }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull(),
  payloadHash: varchar('payload_hash', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  identity: primaryKey({ columns: [table.roomId, table.actorKey, table.requestId] }),
  roomAge: index('room_playback_requests_room_age_idx').on(table.roomId, table.createdAt.desc()),
}));
