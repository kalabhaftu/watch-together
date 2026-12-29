import { MAX_ROOM_CAPACITY } from './room-capacity';

export const ROOM_REACTION_EMOJIS: readonly string[] = ['👍', '❤️', '😂', '🎉', '😮', '👀'];
export const MAX_ROOM_REACTION_MEMBERS = MAX_ROOM_CAPACITY;

export const MAX_ROOM_REACTION_TYPES = 64;
export type RoomReactionEmoji = string;

export type RoomMessageReaction = {
  emoji: RoomReactionEmoji;
  count: number;
  reactedByMe: boolean;
};

export type RoomMessageReactionGroup = {
  messageId: string;
  reactions: RoomMessageReaction[];
};

export type RoomMessageReactionResponse = {
  reactions: RoomMessageReactionGroup[];
};

export type RoomReactionMutation = {
  emoji: RoomReactionEmoji;
  active: boolean;
};

export type RoomReactionMutationResponse = RoomReactionMutation & { messageId: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isRoomReactionEmoji(value: unknown): value is RoomReactionEmoji {
  if (typeof value !== 'string' || value.length > 32 || !value ||
      !/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(value) ||
      !/^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}0-9#*\uFE0F\u200D\u20E3\u{E0020}-\u{E007F}])+$/u.test(value)) return false;
  if (typeof Intl.Segmenter !== 'function') return Array.from(value).length === 1 || value === '❤️';
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)].length === 1;
}

export function compareRoomReactionEmoji(a: string, b: string): number {
  const favorites: readonly string[] = ROOM_REACTION_EMOJIS;
  const first = favorites.indexOf(a), second = favorites.indexOf(b);
  return (first < 0 ? favorites.length : first) - (second < 0 ? favorites.length : second) || a.localeCompare(b);
}

export function isRoomReactionMessageId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function readRoomReactionMutation(value: unknown): RoomReactionMutation | null {
  if (!isRecord(value) || !isRoomReactionEmoji(value.emoji) || typeof value.active !== 'boolean') return null;
  return { emoji: value.emoji, active: value.active };
}

export function readRoomReactionMutationResponse(value: unknown): RoomReactionMutationResponse | null {
  if (!isRecord(value) || !isRoomReactionMessageId(value.messageId)) return null;
  const mutation = readRoomReactionMutation(value);
  return mutation ? { messageId: value.messageId.toLowerCase(), ...mutation } : null;
}

export function readRoomMessageReactionResponse(
  value: unknown,
  expectedMessageIds?: readonly string[],
): RoomMessageReactionResponse | null {
  if (!isRecord(value) || !Array.isArray(value.reactions) || value.reactions.length > 50) return null;
  const expected = expectedMessageIds ? new Set(expectedMessageIds.map((id) => id.toLowerCase())) : null;
  const seenMessageIds = new Set<string>();
  const reactions: RoomMessageReactionGroup[] = [];

  for (const rawGroup of value.reactions) {
    if (!isRecord(rawGroup) || !isRoomReactionMessageId(rawGroup.messageId) || !Array.isArray(rawGroup.reactions) || rawGroup.reactions.length > MAX_ROOM_REACTION_TYPES) {
      return null;
    }
    const messageId = rawGroup.messageId.toLowerCase();
    if (seenMessageIds.has(messageId) || (expected && !expected.has(messageId))) return null;
    seenMessageIds.add(messageId);

    const seenEmojis = new Set<string>();
    const messageReactions: RoomMessageReaction[] = [];
    for (const rawReaction of rawGroup.reactions) {
      if (
        !isRecord(rawReaction) ||
        !isRoomReactionEmoji(rawReaction.emoji) ||
        seenEmojis.has(rawReaction.emoji) ||
        typeof rawReaction.count !== 'number' ||
        !Number.isSafeInteger(rawReaction.count) ||
        rawReaction.count < 1 ||
        rawReaction.count > MAX_ROOM_REACTION_MEMBERS ||
        typeof rawReaction.reactedByMe !== 'boolean'
      ) {
        return null;
      }
      seenEmojis.add(rawReaction.emoji);
      messageReactions.push({
        emoji: rawReaction.emoji,
        count: rawReaction.count,
        reactedByMe: rawReaction.reactedByMe,
      });
    }
    reactions.push({ messageId, reactions: messageReactions });
  }

  if (expected && (seenMessageIds.size !== expected.size || [...expected].some((id) => !seenMessageIds.has(id)))) return null;
  return { reactions };
}
