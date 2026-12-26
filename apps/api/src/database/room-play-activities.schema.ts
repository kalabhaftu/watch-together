import { integer, jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { rooms } from './rooms.schema.js';

// One current activity per room. State is updated while holding the room lock.
export const roomPlayActivities = pgTable('room_play_activities', {
  roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
  id: uuid('id').notNull().defaultRandom(),
  hostId: uuid('host_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 32 }).notNull(),
  revision: integer('revision').notNull().default(0),
  state: jsonb('state').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
});
