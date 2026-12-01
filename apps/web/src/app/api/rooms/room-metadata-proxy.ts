import { dateField, ID_PATTERN, isRecord, stringField, type ProxyValidationResult } from './room-proxy-utils';
import { roomSummary, type SummaryRoom } from './room-directory-proxy';
import { normalizeRoomName } from '../../room-name';

export type RoomMetadataResponse = {
  room: SummaryRoom & { description: string };
};

export function parseRoomMetadataBody(value: Record<string, unknown>): ProxyValidationResult<{
  name: string;
  description: string;
}> {
  const name = typeof value.name === 'string' ? normalizeRoomName(value.name) : null;
  const description = typeof value.description === 'string' ? value.description.trim() : null;
  if (!name) {
    return { ok: false, message: 'Room name must be between 1 and 80 characters.' };
  }
  if (description === null || Array.from(description).length > 500 ||
    new TextEncoder().encode(description).byteLength > 2_000 || description.includes('\u0000')) {
    return { ok: false, message: 'Room description must be 500 characters or fewer.' };
  }
  return { ok: true, value: { name, description } };
}

export function readRoomMetadataResponse(value: unknown): RoomMetadataResponse | null {
  if (!isRecord(value)) return null;
  const summary = roomSummary(value.room);
  if (!summary || !isRecord(value.room) || !ID_PATTERN.test(summary.id)) return null;
  const description = value.room.description;
  const createdAt = dateField(value.room, 'createdAt');
  const ownerId = stringField(value.room, 'ownerId', 36);
  const memberCount = value.room.memberCount;
  const role = stringField(value.room, 'role', 32);
  if (
    typeof description !== 'string' || Array.from(description).length > 500 ||
    new TextEncoder().encode(description).byteLength > 2_000 || description.includes('\u0000') ||
    !createdAt || !ownerId || !ID_PATTERN.test(ownerId) ||
    typeof memberCount !== 'number' || !Number.isSafeInteger(memberCount) || memberCount < 1 || !role
  ) return null;
  return { room: { ...summary, description } };
}
