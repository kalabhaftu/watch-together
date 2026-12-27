import { sql } from 'drizzle-orm';
import { check, customType, integer, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { rooms } from './rooms.schema.js';

const binary = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

export const roomCovers = pgTable('room_covers', {
  roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
  image: binary('image').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  revision: integer('revision').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
  check('room_covers_size_check', sql`${table.sizeBytes} BETWEEN 57 AND 524288 AND octet_length(${table.image}) = ${table.sizeBytes}`),
  check('room_covers_revision_check', sql`${table.revision} > 0`),
]);
