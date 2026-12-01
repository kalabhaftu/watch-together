import { BadRequestException } from '@nestjs/common';

export type RoomJsonObject = Record<string, unknown>;

export function asRoomObject(value: unknown): RoomJsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as RoomJsonObject;
}

export function requiredRoomString(body: RoomJsonObject, field: string, maximumBytes: number): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0 || Buffer.byteLength(value, 'utf8') > maximumBytes) {
    throw new BadRequestException(`${field} is required and must not exceed ${maximumBytes} UTF-8 bytes.`);
  }
  return value;
}

export function roomId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Room identifier is invalid.');
  }
  return value.toLowerCase();
}
