import type { RoomMessage } from '../../../packages/contracts/room-messages';
import type { useDesktopRoomMessagePins } from './useDesktopRoomMessagePins';
import './styles/room-message-pins.css';

type PinsState = ReturnType<typeof useDesktopRoomMessagePins>;

function formatPinnedAt(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat([], { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Unknown time';
}

export function DesktopRoomMessagePinsPanel({ state, isOwner }: { state: PinsState; isOwner: boolean }) {
  return (
    <section className="desktop-room-pins" aria-labelledby="desktop-room-pins-title" aria-busy={state.loading}>
      <div className="desktop-room-pins-heading">
        <div>
          <h3 id="desktop-room-pins-title">Pinned messages</h3>
          <span>{state.pins.length} of {state.maxPins} visible</span>
        </div>
        <button className="text-button" type="button" onClick={() => void state.refresh()} disabled={!state.enabled || state.loading}>
          {state.loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {state.error ? (
        <p className="desktop-room-pins-error" role="alert">
          {state.error}
          <button className="text-button" type="button" onClick={() => void state.refresh()} disabled={state.loading}>Try again</button>
        </p>
      ) : null}
      {!state.enabled ? <p className="desktop-room-pins-empty">Pinned messages are unavailable while room access is unavailable.</p> : null}
      {isOwner && state.pins.length >= state.maxPins ? (
        <p className="desktop-room-pins-empty">The pin limit is reached. Unpin a message before adding another.</p>
      ) : null}
      {state.enabled && !state.error && state.pins.length === 0 ? (
        <p className="desktop-room-pins-empty">{state.loading ? 'Loading pinned messages…' : 'No pinned messages yet.'}</p>
      ) : null}
      {state.enabled && state.pins.length > 0 ? (
        <ol className="desktop-room-pins-list">
          {state.pins.map(({ message, pinnedAt }) => (
            <li key={message.id}>
              <div className="desktop-room-pins-meta">
                <strong>{message.sender.displayName}</strong>
                <time dateTime={pinnedAt}>{formatPinnedAt(pinnedAt)}</time>
              </div>
              <p>{message.content}</p>
              {isOwner ? (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => void state.setPinned(message.id, false)}
                  disabled={state.pendingMessageId !== null || state.loading}
                >
                  {state.pendingMessageId === message.id ? 'Unpinning…' : 'Unpin'}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export function DesktopRoomMessagePinButton({
  message,
  state,
  isOwner,
}: {
  message: RoomMessage;
  state: PinsState;
  isOwner: boolean;
}) {
  if (!isOwner || !state.enabled || message.deletedAt !== null) return null;
  const pinned = state.pins.some((entry) => entry.message.id === message.id);
  const atLimit = !pinned && state.pins.length >= state.maxPins;
  if (atLimit) return null;
  return (
    <button
      className="text-button desktop-room-pin-action"
      type="button"
      aria-pressed={pinned}
      aria-label={`${pinned ? 'Unpin' : 'Pin'} message ${message.sequence}`}
      onClick={() => void state.setPinned(message.id, !pinned)}
      disabled={state.pendingMessageId !== null || state.loading}
    >
      {state.pendingMessageId === message.id ? (pinned ? 'Unpinning…' : 'Pinning…') : pinned ? 'Unpin' : 'Pin'}
    </button>
  );
}
