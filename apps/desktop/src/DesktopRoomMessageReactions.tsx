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
  picker = false,
  onToggle,
}: {
  messageId: string;
  reactions: readonly RoomMessageReaction[];
  pendingReactions: Readonly<Record<string, boolean>>;
  disabled: boolean;
  loading: boolean;
  picker?: boolean;
  onToggle(emoji: RoomReactionEmoji): void;
}) {
  const visibleEmojis = picker ? ROOM_REACTION_EMOJIS : ROOM_REACTION_EMOJIS.filter(
    (emoji) => reactions.some((item) => item.emoji === emoji && item.count > 0),
  );
  if (!visibleEmojis.length) return null;
  return (
    <div className="desktop-room-message-reactions" role="group" aria-label={loading ? 'Loading message reactions' : 'Message reactions'}>
      {visibleEmojis.map((emoji) => {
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
