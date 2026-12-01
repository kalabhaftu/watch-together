import { BadRequestException } from '@nestjs/common';

type RoomActivityCursor = { roomId: string; sequence: number };

export function encodeRoomActivityCursor(roomId: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ roomId, sequence }), 'utf8').toString('base64url');
}

export function decodeRoomActivityCursor(value: string, roomId: string): RoomActivityCursor {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) {
    throw new BadRequestException('Activity cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid cursor');
    const cursor = parsed as { roomId?: unknown; sequence?: unknown };
    if (
      Object.keys(parsed).length !== 2 ||
      typeof cursor.roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.roomId) ||
      cursor.roomId.toLowerCase() !== roomId ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence <= 0
    ) {
      throw new Error('invalid cursor values');
    }
    return { roomId: cursor.roomId.toLowerCase(), sequence: cursor.sequence };
  } catch {
    throw new BadRequestException('Activity cursor is invalid.');
  }
}
