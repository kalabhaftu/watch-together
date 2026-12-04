import { foreignKey, index, pgTable, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core';
import { mediaAssets } from './media-library.schema.js';
import { roomQueueItems } from './playback.schema.js';
import { rooms } from './rooms.schema.js';

export const roomMediaShares = pgTable(
  'room_media_shares',
  {
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    queueItemId: uuid('queue_item_id').notNull(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    primaryKey: primaryKey({ columns: [table.roomId, table.queueItemId] }),
    queueItem: foreignKey({
      name: 'room_media_shares_queue_item_fk',
      columns: [table.roomId, table.queueItemId],
      foreignColumns: [roomQueueItems.roomId, roomQueueItems.id],
    }).onDelete('cascade'),
    assetLookup: index('room_media_shares_asset_idx').on(table.assetId, table.roomId),
  }),
);
