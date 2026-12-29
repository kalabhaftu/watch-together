'use client';

import { useRef, useState } from 'react';
import {
  DIRECT_MESSAGE_REACTION_EMOJIS,
  type DirectMessageReactionEmoji,
  type DirectMessageReactionGroup,
} from '../../../../../packages/contracts/direct-message-reactions';
import styles from './direct-message-reactions.module.css';
import { MessageReactionPicker } from '../ui/message-reaction-picker';

const reactionCountPluralRules = new Intl.PluralRules();

function reactionLabel(emoji: string, count: number): string {
  return `${emoji}, ${count} ${reactionCountPluralRules.select(count) === 'one' ? 'reaction' : 'reactions'}`;
}

export function DirectMessageReactions({ group, pending, disabled, onToggle }: {
  group: DirectMessageReactionGroup;
  pending: boolean;
  disabled: boolean;
  onToggle(messageId: string, emoji: DirectMessageReactionEmoji, active: boolean): void | Promise<void>;
}) {
  const picker = useRef<HTMLDetailsElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  function choose(emoji: DirectMessageReactionEmoji) {
    if (disabled || pending) return;
    const active = group.reactions.find((reaction) => reaction.emoji === emoji)?.reactedByMe ?? false;
    if (picker.current?.open) {
      picker.current.open = false;
      picker.current.querySelector('summary')?.focus();
    }
    void onToggle(group.messageId, emoji, !active);
  }

  if (disabled && group.reactions.length === 0) return null;
  return (
    <div className={styles.reactions} role="group" aria-label="Message reactions">
      {group.reactions.map((reaction) => (
        <button key={reaction.emoji} type="button" className={styles.reaction} aria-pressed={reaction.reactedByMe}
          aria-label={reactionLabel(reaction.emoji, reaction.count)}
          disabled={disabled || pending} onClick={() => choose(reaction.emoji)}>
          <span aria-hidden="true">{reaction.emoji} {reaction.count}</span>
        </button>
      ))}
      {!disabled ? (
        <details ref={picker} className={styles.picker} onToggle={(event) => setPickerOpen(event.currentTarget.open)}>
          <summary aria-label="Add a reaction">+ React</summary>
          <div className={styles.options} role="group" aria-label="Choose a reaction">
            {DIRECT_MESSAGE_REACTION_EMOJIS.map((emoji) => (
              <button key={emoji} type="button" className={styles.reaction} disabled={pending}
                aria-label={`React with ${emoji}`} onClick={() => choose(emoji)}>{emoji}</button>
            ))}
            {pickerOpen ? <MessageReactionPicker disabled={pending} onSelect={choose} /> : null}
          </div>
        </details>
      ) : null}
    </div>
  );
}
