import { eq } from 'drizzle-orm';
import { readPlaybackSource } from '../../../../packages/contracts/room-playback.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomPlayback } from '../database/schema.js';
import type { PlaybackSnapshot } from './playback-contracts.js';

export function playbackView(row: typeof roomPlayback.$inferSelect): PlaybackSnapshot {
  const descriptor = row.sourceKind === 'local-file'
    ? { kind: 'local-file', fingerprint: { algorithm: 'sha-256-sampled-v1', digestHex: row.sourceFingerprint },
      ...(row.localFileName ? { fileName: row.localFileName } : {}) }
    : row.sourceKind === 'url'
      ? { kind: 'url', url: row.sourceUrl }
      : null;
  const source = readPlaybackSource(descriptor, process.env.NODE_ENV === 'development');
  if (!source) throw new Error('Playback source row is invalid.');
  return {
    roomId: row.roomId,
    revision: row.revision,
    source,
    title: row.title,
    streamSessionId: row.streamSessionId,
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
