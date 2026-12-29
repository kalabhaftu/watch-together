import {
  MESSAGE_REACTION_EMOJIS,
} from './message-reaction-emoji';
import { MAX_MESSAGE_REACTION_TYPES, isExtendedMessageReactionEmoji } from './extended-message-reaction-emoji';

export const DIRECT_MESSAGE_REACTION_EMOJIS = MESSAGE_REACTION_EMOJIS;
export type DirectMessageReactionEmoji = string;
export type DirectMessageReactionGroup = {
  messageId: string;
  reactions: Array<{ emoji: DirectMessageReactionEmoji; count: number; reactedByMe: boolean }>;
};
export type DirectMessageReactionResponse = { reactions: DirectMessageReactionGroup[] };
export type DirectMessageReactionMutation = { emoji: DirectMessageReactionEmoji; active: boolean };
export type DirectMessageReactionMutationResponse = DirectMessageReactionMutation & { messageId: string };

const MESSAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export const isDirectMessageReactionEmoji = isExtendedMessageReactionEmoji;

export function isDirectMessageReactionMessageId(value: unknown): value is string {
  return typeof value === 'string' && MESSAGE_ID.test(value);
}

export function readDirectMessageReactionMutation(value: unknown): DirectMessageReactionMutation | null {
  if (!isRecord(value) || !exactKeys(value, ['emoji', 'active']) ||
    !isDirectMessageReactionEmoji(value.emoji) || typeof value.active !== 'boolean') return null;
  return { emoji: value.emoji, active: value.active };
}

export function readDirectMessageReactionMutationResponse(value: unknown): DirectMessageReactionMutationResponse | null {
  if (!isRecord(value) || !exactKeys(value, ['messageId', 'emoji', 'active']) ||
    !isDirectMessageReactionMessageId(value.messageId) || !isDirectMessageReactionEmoji(value.emoji) ||
    typeof value.active !== 'boolean') return null;
  return { messageId: value.messageId.toLowerCase(), emoji: value.emoji, active: value.active };
}

export function readDirectMessageReactionResponse(
  value: unknown,
  expectedMessageIds?: readonly string[],
): DirectMessageReactionResponse | null {
  if (!isRecord(value) || !exactKeys(value, ['reactions']) || !Array.isArray(value.reactions) ||
    value.reactions.length > 50 || (expectedMessageIds && value.reactions.length !== expectedMessageIds.length)) return null;
  const groups: DirectMessageReactionGroup[] = [];
  const seen = new Set<string>();
  for (const entry of value.reactions) {
    if (!isRecord(entry) || !exactKeys(entry, ['messageId', 'reactions']) ||
      !isDirectMessageReactionMessageId(entry.messageId) || !Array.isArray(entry.reactions) ||
      entry.reactions.length > MAX_MESSAGE_REACTION_TYPES) return null;
    const messageId = entry.messageId.toLowerCase();
    if (seen.has(messageId) || (expectedMessageIds && expectedMessageIds[groups.length]?.toLowerCase() !== messageId)) return null;
    seen.add(messageId);
    const emojis = new Set<string>();
    const reactions: DirectMessageReactionGroup['reactions'] = [];
    for (const reaction of entry.reactions) {
      if (!isRecord(reaction) || !exactKeys(reaction, ['emoji', 'count', 'reactedByMe']) ||
        !isDirectMessageReactionEmoji(reaction.emoji) || emojis.has(reaction.emoji) ||
        typeof reaction.count !== 'number' || !Number.isSafeInteger(reaction.count) || reaction.count < 1 ||
        typeof reaction.reactedByMe !== 'boolean') return null;
      emojis.add(reaction.emoji);
      reactions.push({ emoji: reaction.emoji, count: reaction.count, reactedByMe: reaction.reactedByMe });
    }
    groups.push({ messageId, reactions });
  }
  return { reactions: groups };
}
