import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomPlaybackRequests } from '../database/schema.js';
import type { PlaybackCommand } from './playback-contracts.js';

type ReceiptQuery = Pick<ApplicationDatabase, 'select' | 'insert' | 'execute'>;
type Receipt = { roomId: string; actorKey: string; userId: string | null; requestId: string; payloadHash: string };
type QueuePlaybackRequest = { command: 'queue-next'; expectedRevision: number; itemId?: string };
type PlaybackCompletionRequest = { command: 'playback-complete'; expectedRevision: number; positionMs: number };

function digest(value: string) { return createHash('sha256').update(value).digest('hex'); }

export function playbackRequestReceipt(
  roomId: string, userId: string | null, guestTokenHash: string | null, requestId: string,
  command: PlaybackCommand | QueuePlaybackRequest | PlaybackCompletionRequest,
): Receipt {
  if (!userId && !guestTokenHash) throw new Error('A playback actor is required.');
  return { roomId, userId, requestId, actorKey: digest(userId ? `member:${userId}` : `guest:${guestTokenHash}`),
    payloadHash: digest(JSON.stringify(command)) };
}

// Called under the room write lock. Keep at most 256 receipts and at most 24 hours of replay history.
export async function findPlaybackRequest(query: ReceiptQuery, receipt: Receipt): Promise<boolean> {
  await query.execute(sql`DELETE FROM ${roomPlaybackRequests} WHERE ${roomPlaybackRequests.roomId} = ${receipt.roomId}
    AND ${roomPlaybackRequests.createdAt} < now() - interval '24 hours'`);
  const [previous] = await query.select({ hash: roomPlaybackRequests.payloadHash }).from(roomPlaybackRequests).where(and(
    eq(roomPlaybackRequests.roomId, receipt.roomId), eq(roomPlaybackRequests.actorKey, receipt.actorKey),
    eq(roomPlaybackRequests.requestId, receipt.requestId),
  )).limit(1);
  if (!previous) return false;
  if (previous.hash !== receipt.payloadHash) throw new ConflictException({
    code: 'PLAYBACK_REQUEST_CONFLICT', message: 'This playback request ID was already used for a different command.',
  });
  return true;
}

export async function recordPlaybackRequest(query: ReceiptQuery, receipt: Receipt): Promise<void> {
  await query.insert(roomPlaybackRequests).values(receipt);
  await query.execute(sql`DELETE FROM ${roomPlaybackRequests} WHERE ${roomPlaybackRequests.roomId} = ${receipt.roomId}
    AND (${roomPlaybackRequests.actorKey}, ${roomPlaybackRequests.requestId}) IN (
      SELECT actor_key, request_id FROM room_playback_requests WHERE room_id = ${receipt.roomId}
      ORDER BY created_at DESC, actor_key DESC, request_id DESC OFFSET 256
    )`);
}
