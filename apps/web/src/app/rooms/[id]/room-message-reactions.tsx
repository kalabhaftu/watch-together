'use client';

import {
  ROOM_REACTION_EMOJIS,
  type RoomMessageReaction,
  type RoomReactionEmoji,
} from '../../../../../../packages/contracts/room-reactions';
import styles from './room-message-reactions.module.css';

export function RoomMessageReactions({
  messageId,
  reactions,
  pendingReactions,
  disabled,
  onToggle,
}: {
  messageId: string;
  reactions: readonly RoomMessageReaction[];
  pendingReactions: Readonly<Record<string, boolean>>;
  disabled: boolean;
  onToggle(emoji: RoomReactionEmoji): void;
}) {
  const active = ROOM_REACTION_EMOJIS.map((emoji) => reactions.find((item) => item.emoji === emoji)).filter(
    (reaction): reaction is RoomMessageReaction => Boolean(reaction && reaction.count > 0),
  );
  if (active.length === 0) return null;

  return (
    <div className={styles.reactions} role="group" aria-label="Message reactions">
      {active.map(({ emoji, count, reactedByMe }) => {
        const key = `${messageId}:${emoji}`;
        return (
          <button
            key={emoji}
            type="button"
            className={styles.reaction}
            aria-label={`${reactedByMe ? 'Remove your' : 'Add'} ${emoji} reaction, ${count} total`}
            aria-pressed={reactedByMe}
            disabled={disabled || Boolean(pendingReactions[key])}
            onClick={() => onToggle(emoji)}
          >
            <span aria-hidden="true">{emoji}</span>
            <span className={styles.count}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}
