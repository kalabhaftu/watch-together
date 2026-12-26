import { sql } from 'drizzle-orm';
import { check, pgTable, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { rooms } from './rooms.schema.js';

export const roomSlugs = pgTable('room_slugs', {
  roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
  slug: varchar('slug', { length: 48 }).notNull(),
}, (table) => ({
  uniqueSlug: uniqueIndex('room_slugs_slug_unique').on(table.slug),
  slugValid: check('room_slugs_slug_check', sql`length(${table.slug}) BETWEEN 3 AND 48 AND ${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
}));
