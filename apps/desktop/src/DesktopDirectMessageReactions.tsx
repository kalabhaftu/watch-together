import {
  DIRECT_MESSAGE_REACTION_EMOJIS,
  type DirectMessageReactionEmoji,
  type DirectMessageReactionGroup,
} from '../../../packages/contracts/direct-message-reactions';

export function DesktopDirectMessageReactions({
  messageId,
  reactions,
  pending,
  disabled,
  onToggle,
}: {
  messageId: string;
  reactions: DirectMessageReactionGroup['reactions'];
  pending: Readonly<Record<string, boolean>>;
  disabled: boolean;
  onToggle(emoji: DirectMessageReactionEmoji): void;
}) {
  return (
    <div className="desktop-room-message-reactions" role="group" aria-label="Message reactions">
      {DIRECT_MESSAGE_REACTION_EMOJIS.map((emoji) => {
        const reaction = reactions.find((item) => item.emoji === emoji);
        const selected = reaction?.reactedByMe ?? false;
        return (
          <button
            key={emoji}
            className={selected ? 'desktop-room-reaction is-selected' : 'desktop-room-reaction'}
            type="button"
            aria-label={`${selected ? 'Remove your' : 'Add'} ${emoji} reaction${reaction ? `, ${reaction.count} total` : ''}`}
            aria-pressed={selected}
            disabled={disabled || Boolean(pending[`${messageId.toLowerCase()}:${emoji}`])}
            onClick={() => onToggle(emoji)}
          >
            <span aria-hidden="true">{emoji}</span>
            {reaction ? <span className="desktop-room-reaction-count">{reaction.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
