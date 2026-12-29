import { MESSAGE_REACTION_EMOJIS } from './message-reaction-emoji';

export const MAX_MESSAGE_REACTION_TYPES = 64;
const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

export function isExtendedMessageReactionEmoji(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 32 || !value ||
      !/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(value) ||
      !/^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}0-9#*\uFE0F\u200D\u20E3\u{E0020}-\u{E007F}])+$/u.test(value)) return false;
  if (!graphemes) return Array.from(value).length === 1 || value === '❤️';
  return [...graphemes.segment(value)].length === 1;
}

export function compareMessageReactionEmoji(a: string, b: string): number {
  const favorites: readonly string[] = MESSAGE_REACTION_EMOJIS;
  const first = favorites.indexOf(a), second = favorites.indexOf(b);
  return (first < 0 ? favorites.length : first) - (second < 0 ? favorites.length : second) || a.localeCompare(b);
}
