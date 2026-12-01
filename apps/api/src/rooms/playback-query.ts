import { eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomPlayback } from '../database/schema.js';
import type { PlaybackSnapshot } from './playback-contracts.js';

export function playbackView(row: typeof roomPlayback.$inferSelect): PlaybackSnapshot {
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

export async function readPlayback(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
): Promise<PlaybackSnapshot | null> {
  const [row] = await query.select().from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1);
  return row ? playbackView(row) : null;
}
