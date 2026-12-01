import {
  ROOM_REACTION_EMOJIS,
  type RoomMessageReaction,
  type RoomReactionEmoji,
} from '../../../packages/contracts/room-reactions';

export function DesktopRoomMessageReactions({
  messageId,
  reactions,
  pendingReactions,
  disabled,
  loading,
  onToggle,
}: {
  messageId: string;
  reactions: readonly RoomMessageReaction[];
  pendingReactions: Readonly<Record<string, boolean>>;
  disabled: boolean;
  loading: boolean;
  onToggle(emoji: RoomReactionEmoji): void;
}) {
  return (
    <div className="desktop-room-message-reactions" role="group" aria-label={loading ? 'Loading message reactions' : 'Message reactions'}>
      {ROOM_REACTION_EMOJIS.map((emoji) => {
        const reaction = reactions.find((item) => item.emoji === emoji);
        const reactedByMe = reaction?.reactedByMe ?? false;
        const count = reaction?.count ?? 0;
        const pendingKey = `${messageId}:${emoji}`;
        return (
          <button
            key={emoji}
            className={reactedByMe ? 'desktop-room-reaction is-selected' : 'desktop-room-reaction'}
            type="button"
            aria-label={`${reactedByMe ? 'Remove your' : 'Add'} ${emoji} reaction${count ? `, ${count} total` : ''}`}
            aria-pressed={reactedByMe}
            disabled={disabled || loading || Boolean(pendingReactions[pendingKey])}
            onClick={() => onToggle(emoji)}
          >
            <span aria-hidden="true">{emoji}</span>
            {count > 0 ? <span className="desktop-room-reaction-count">{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
