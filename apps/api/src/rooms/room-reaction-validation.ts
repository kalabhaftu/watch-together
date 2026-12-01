import { BadRequestException } from '@nestjs/common';

export const ROOM_REACTION_EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '👀'] as const;
export type RoomReactionEmoji = (typeof ROOM_REACTION_EMOJIS)[number];

const REACTION_EMOJI_SET: ReadonlySet<string> = new Set(ROOM_REACTION_EMOJIS);
const MESSAGE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_IDS = 50;

export function isRoomReactionEmoji(value: unknown): value is RoomReactionEmoji {
  return typeof value === 'string' && REACTION_EMOJI_SET.has(value);
}

export function roomReactionMessageId(value: string): string {
  if (!MESSAGE_ID_PATTERN.test(value)) throw new BadRequestException('Message identifier is invalid.');
  return value.toLowerCase();
}

export function roomReactionMessageIds(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Choose 1 to 50 valid message identifiers.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).length !== 1 || typeof query.messageIds !== 'string' || query.messageIds.length > 1_849) {
    throw new BadRequestException('Choose 1 to 50 valid message identifiers.');
  }
  const rawIds = query.messageIds.split(',');
  if (rawIds.length < 1 || rawIds.length > MAX_MESSAGE_IDS) {
    throw new BadRequestException('Choose 1 to 50 valid message identifiers.');
  }
  const ids = rawIds.map(roomReactionMessageId);
  if (new Set(ids).size !== ids.length) throw new BadRequestException('Message identifiers must be unique.');
  return ids;
}
