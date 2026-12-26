import { ConflictException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMessagePlaybackTimes } from '../database/room-message-playback-times.schema.js';
import { roomPlayback } from '../database/schema.js';
import { playbackPositionAt } from './playback-position.js';

export async function hasRoomMessagePlaybackTime(query: Pick<ApplicationDatabase, 'select'>, messageId: string): Promise<boolean> {
  const [row] = await query.select({ messageId: roomMessagePlaybackTimes.messageId })
    .from(roomMessagePlaybackTimes).where(eq(roomMessagePlaybackTimes.messageId, messageId)).limit(1);
  return Boolean(row);
}

/** Capture while the caller holds the room lock used by playback mutations. */
export async function captureRoomMessagePlaybackTime(
  query: Pick<ApplicationDatabase, 'select'>, roomId: string, now: Date,
): Promise<number> {
  const [playback] = await query.select({
    positionMs: roomPlayback.positionMs, isPlaying: roomPlayback.isPlaying,
    playbackRate: roomPlayback.playbackRate, updatedAt: roomPlayback.updatedAt,
  }).from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1);
  if (!playback) throw new ConflictException({
    code: 'ROOM_PLAYBACK_UNAVAILABLE', message: 'Start room playback before adding a playback timestamp.',
  });
  return playbackPositionAt(playback, now);
}
