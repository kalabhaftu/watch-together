import { desc, eq } from 'drizzle-orm';
import type { RoomPlaybackActivityKind } from '../../../../packages/contracts/room-playback-activity.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomPlaybackActivities } from '../database/room-playback-activity.schema.js';

type ActivityTransaction = Pick<ApplicationDatabase, 'select' | 'insert' | 'update' | 'delete'>;
const RETAINED_EVENTS_PER_ROOM = 500;
const CONTROL_WINDOW_MS = 10_000;
const CONTROL_KINDS = new Set<RoomPlaybackActivityKind>(['played', 'paused', 'seeked', 'rate_changed']);

/** The caller holds the room update lock and has authorized a real state change. */
export async function recordRoomPlaybackActivity(
  tx: ActivityTransaction, roomId: string, kind: RoomPlaybackActivityKind, positionMs: number | null = null, now = new Date(),
): Promise<void> {
  const [latest] = await tx.select({ id: roomPlaybackActivities.id, kind: roomPlaybackActivities.kind, createdAt: roomPlaybackActivities.createdAt })
    .from(roomPlaybackActivities).where(eq(roomPlaybackActivities.roomId, roomId))
    .orderBy(desc(roomPlaybackActivities.createdAt), desc(roomPlaybackActivities.id)).limit(1);
  if (latest && CONTROL_KINDS.has(kind) && latest.kind === kind && now.getTime() - latest.createdAt.getTime() < CONTROL_WINDOW_MS) {
    // Keep the original timestamp/cursor stable while reflecting the latest seek.
    if (kind === 'seeked') await tx.update(roomPlaybackActivities).set({ positionMs }).where(eq(roomPlaybackActivities.id, latest.id));
    return;
  }
  // A room can record multiple changes in the same millisecond. Preserve write
  // order even when UUID sorting would otherwise put an older event last.
  const createdAt = latest && latest.createdAt.getTime() >= now.getTime()
    ? new Date(latest.createdAt.getTime() + 1) : now;
  await tx.insert(roomPlaybackActivities).values({ roomId, kind, positionMs, createdAt });
  // The index supports a bounded 501-row scan. The room lock serializes writers.
  const [overflow] = await tx.select({ id: roomPlaybackActivities.id }).from(roomPlaybackActivities)
    .where(eq(roomPlaybackActivities.roomId, roomId))
    .orderBy(desc(roomPlaybackActivities.createdAt), desc(roomPlaybackActivities.id))
    .limit(1).offset(RETAINED_EVENTS_PER_ROOM);
  if (overflow) await tx.delete(roomPlaybackActivities).where(eq(roomPlaybackActivities.id, overflow.id));
}
