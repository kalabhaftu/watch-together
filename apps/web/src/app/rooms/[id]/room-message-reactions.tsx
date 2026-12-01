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
  return (
    <div className={styles.reactions} role="group" aria-label="Message reactions">
      {ROOM_REACTION_EMOJIS.map((emoji) => {
        const reaction = reactions.find((item) => item.emoji === emoji);
        const reactedByMe = reaction?.reactedByMe ?? false;
        const count = reaction?.count ?? 0;
        const key = `${messageId}:${emoji}`;
        return (
          <button
            key={emoji}
            type="button"
            className={styles.reaction}
            aria-label={`${reactedByMe ? 'Remove your' : 'Add'} ${emoji} reaction${count ? `, ${count} total` : ''}`}
            aria-pressed={reactedByMe}
            disabled={disabled || Boolean(pendingReactions[key])}
            onClick={() => onToggle(emoji)}
          >
            <span aria-hidden="true">{emoji}</span>
            {count > 0 ? <span className={styles.count}>{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
