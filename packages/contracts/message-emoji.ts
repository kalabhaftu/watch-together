export type MessageEmoji = { emoji: string; keywords: string[] };

export const MESSAGE_EMOJI: readonly MessageEmoji[] = [
  { emoji: '😀', keywords: ['grin', 'happy', 'smile'] },
  { emoji: '😃', keywords: ['smile', 'happy', 'joy'] },
  { emoji: '😄', keywords: ['smile', 'happy', 'laugh'] },
  { emoji: '😁', keywords: ['grin', 'happy', 'teeth'] },
  { emoji: '😂', keywords: ['laugh', 'cry', 'tears', 'funny'] },
  { emoji: '🤣', keywords: ['laugh', 'rolling', 'funny'] },
  { emoji: '😊', keywords: ['smile', 'blush', 'happy'] },
  { emoji: '🙂', keywords: ['smile', 'slight', 'happy'] },
  { emoji: '😉', keywords: ['wink', 'playful'] },
  { emoji: '😍', keywords: ['love', 'heart eyes', 'adore'] },
  { emoji: '🥰', keywords: ['love', 'hearts', 'happy'] },
  { emoji: '😘', keywords: ['kiss', 'love'] },
  { emoji: '😎', keywords: ['cool', 'sunglasses'] },
  { emoji: '🤔', keywords: ['think', 'hmm', 'question'] },
  { emoji: '😮', keywords: ['surprise', 'wow', 'open mouth'] },
  { emoji: '😱', keywords: ['shock', 'scream', 'fear'] },
  { emoji: '😢', keywords: ['sad', 'cry', 'tear'] },
  { emoji: '😭', keywords: ['cry', 'sad', 'sob'] },
  { emoji: '😡', keywords: ['angry', 'mad'] },
  { emoji: '😴', keywords: ['sleep', 'tired'] },
  { emoji: '🙃', keywords: ['upside down', 'silly'] },
  { emoji: '🤩', keywords: ['star eyes', 'excited'] },
  { emoji: '🥳', keywords: ['party', 'celebrate'] },
  { emoji: '🤗', keywords: ['hug', 'happy'] },
  { emoji: '👍', keywords: ['thumbs up', 'yes', 'like', 'approve'] },
  { emoji: '👎', keywords: ['thumbs down', 'no', 'dislike'] },
  { emoji: '👏', keywords: ['clap', 'applause', 'well done'] },
  { emoji: '🙌', keywords: ['hooray', 'hands', 'celebrate'] },
  { emoji: '🙏', keywords: ['please', 'thanks', 'pray'] },
  { emoji: '👋', keywords: ['wave', 'hello', 'bye'] },
  { emoji: '✌️', keywords: ['peace', 'victory', 'two'] },
  { emoji: '👌', keywords: ['okay', 'ok', 'perfect'] },
  { emoji: '🤝', keywords: ['handshake', 'agree'] },
  { emoji: '💪', keywords: ['strong', 'muscle'] },
  { emoji: '❤️', keywords: ['red heart', 'love'] },
  { emoji: '🧡', keywords: ['orange heart', 'love'] },
  { emoji: '💛', keywords: ['yellow heart', 'love'] },
  { emoji: '💚', keywords: ['green heart', 'love'] },
  { emoji: '💙', keywords: ['blue heart', 'love'] },
  { emoji: '💜', keywords: ['purple heart', 'love'] },
  { emoji: '🖤', keywords: ['black heart', 'love'] },
  { emoji: '💔', keywords: ['broken heart', 'sad'] },
  { emoji: '💕', keywords: ['hearts', 'love'] },
  { emoji: '🔥', keywords: ['fire', 'hot', 'lit'] },
  { emoji: '✨', keywords: ['sparkles', 'magic', 'shine'] },
  { emoji: '⭐', keywords: ['star', 'favorite'] },
  { emoji: '🎉', keywords: ['party', 'celebrate', 'confetti'] },
  { emoji: '🎊', keywords: ['confetti', 'celebrate'] },
  { emoji: '🎬', keywords: ['movie', 'film', 'clapper'] },
  { emoji: '🍿', keywords: ['popcorn', 'movie', 'watch'] },
  { emoji: '🎥', keywords: ['camera', 'movie', 'film'] },
  { emoji: '🎮', keywords: ['game', 'controller'] },
  { emoji: '🎵', keywords: ['music', 'note'] },
  { emoji: '☕', keywords: ['coffee', 'drink'] },
  { emoji: '🍕', keywords: ['pizza', 'food'] },
  { emoji: '🐶', keywords: ['dog', 'puppy'] },
  { emoji: '🐱', keywords: ['cat', 'kitten'] },
  { emoji: '🚀', keywords: ['rocket', 'launch', 'space'] },
  { emoji: '✅', keywords: ['check', 'done', 'yes'] },
  { emoji: '❌', keywords: ['cross', 'no', 'cancel'] },
  { emoji: '❓', keywords: ['question', 'help'] },
  { emoji: '👀', keywords: ['eyes', 'look', 'watch'] },
];

export function searchMessageEmoji(query: string): readonly MessageEmoji[] {
  const terms = query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
  return MESSAGE_EMOJI.filter((item) =>
    terms.every((term) => item.emoji.includes(term) || item.keywords.some((keyword) => keyword.includes(term))));
}

/** Textarea selections and caret offsets are UTF-16 offsets. Limits count Unicode code points. */
export function insertMessageEmoji(
  draft: string, emoji: string, selectionStart: number, selectionEnd: number, maxCodePoints: number,
): { value: string; caret: number } | null {
  if (!MESSAGE_EMOJI.some((item) => item.emoji === emoji)) return null;
  const start = Math.max(0, Math.min(draft.length, Math.trunc(selectionStart)));
  const end = Math.max(start, Math.min(draft.length, Math.trunc(selectionEnd)));
  const value = draft.slice(0, start) + emoji + draft.slice(end);
  if (Array.from(value).length > maxCodePoints) return null;
  return { value, caret: start + emoji.length };
}
