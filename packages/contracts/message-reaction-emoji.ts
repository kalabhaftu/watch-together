export const MESSAGE_REACTION_EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '👀'] as const;
export type MessageReactionEmoji = (typeof MESSAGE_REACTION_EMOJIS)[number];

const EMOJIS: ReadonlySet<string> = new Set(MESSAGE_REACTION_EMOJIS);

export function isMessageReactionEmoji(value: unknown): value is MessageReactionEmoji {
  return typeof value === 'string' && EMOJIS.has(value);
}
