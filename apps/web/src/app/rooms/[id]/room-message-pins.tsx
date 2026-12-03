'use client';

import type { RoomMessage } from '../../../../../../packages/contracts/room-messages';
import { MAX_ROOM_MESSAGE_PINS } from '../../../../../../packages/contracts/room-message-pins';
import type { useRoomMessagePins } from './use-room-message-pins';
import styles from './room-message-pins.module.css';

type PinsState = ReturnType<typeof useRoomMessagePins>;

function pinnedTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat([], { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : '';
}

export function RoomMessagePinsPanel({ pins, isOwner, state }: {
  pins: PinsState['pins'];
  isOwner: boolean;
  state: PinsState;
}) {
  return (
    <section className={styles.panel} aria-labelledby="room-message-pins-title" aria-busy={state.loading}>
      <div className={styles.heading}>
        <div>
          <h4 id="room-message-pins-title">Pinned messages</h4>
          <p>{pins.length} visible</p>
        </div>
        {state.loading ? <span className={styles.status} role="status">Refreshing…</span> : null}
      </div>
      {state.error ? (
        <div className={styles.error} role="alert">
          <span>{state.error}</span>
          <button type="button" className={styles.action} onClick={() => void state.refresh()} disabled={state.loading}>
            Try again
          </button>
        </div>
      ) : null}
      {pins.length === 0 ? (
        <p className={styles.empty}>{state.loading ? 'Loading pinned messages…' : 'No pinned messages yet.'}</p>
      ) : (
        <ol className={styles.list}>
          {pins.map(({ message, pinnedAt }) => (
            <li className={styles.item} key={message.id}>
              <div className={styles.itemHeading}>
                <strong>{message.sender.displayName}</strong>
                <time dateTime={pinnedAt}>{pinnedTime(pinnedAt)}</time>
              </div>
              <p>{message.content}</p>
              {isOwner ? (
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => void state.setPinned(message.id, false)}
                  disabled={state.pendingMessageId !== null}
                  aria-label={`Unpin message ${message.sequence}`}
                >
                  {state.pendingMessageId === message.id ? 'Unpinning…' : 'Unpin'}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function RoomMessagePinButton({
  message,
  isOwner,
  state,
}: {
  message: RoomMessage;
  isOwner: boolean;
  state: PinsState;
}) {
  if (!isOwner || message.deletedAt !== null) return null;
  const isPinned = state.pins.some((pin) => pin.message.id === message.id);
  const busy = state.pendingMessageId === message.id;
  return (
    <button
      type="button"
      className={styles.action}
      aria-pressed={isPinned}
      aria-label={`${isPinned ? 'Unpin' : 'Pin'} message ${message.sequence}`}
      onClick={() => void state.setPinned(message.id, !isPinned)}
      disabled={state.pendingMessageId !== null}
    >
      {busy ? (isPinned ? 'Unpinning…' : 'Pinning…') : isPinned ? 'Unpin' : 'Pin'}
    </button>
  );
}
