import { MAX_DIRECT_MESSAGE_PINS } from '../../../packages/contracts/direct-message-pins';
import type { useDesktopDirectMessagePins } from './useDesktopDirectMessagePins';
import { formatDirectMessageTime } from './desktop-direct-message-utils';
import styles from './DesktopDirectMessagePins.module.css';

type Pins = ReturnType<typeof useDesktopDirectMessagePins>;

export function DesktopDirectMessagePinButton({ messageId, pins, disabled }: {
  messageId: string;
  pins: Pins;
  disabled: boolean;
}) {
  const pinned = pins.pins.some((pin) => pin.message.id.toLowerCase() === messageId.toLowerCase());
  const limitReached = !pinned && pins.pins.length >= MAX_DIRECT_MESSAGE_PINS;
  return (
    <button className="text-button" type="button" disabled={disabled || !pins.ready || pins.pending !== null || limitReached}
      onClick={() => void pins.setPinned(messageId, !pinned)} aria-label={pinned ? 'Unpin message' : 'Pin message'}>
      {pinned ? 'Unpin' : 'Pin'}
    </button>
  );
}

export function DesktopDirectMessagePins({ pins }: { pins: Pins }) {
  return (
    <details className={styles.pins}>
      <summary>Pinned messages{pins.ready ? ` (${pins.pins.length})` : ''}</summary>
      <div className={styles.panel}>
        {pins.error && <p role="status">{pins.error}</p>}
        {!pins.ready && !pins.error && <p>Loading pinned messages…</p>}
        {pins.ready && pins.pins.length === 0 && <p>No pinned messages.</p>}
        {pins.pins.map(({ message, pinnedAt }) => (
          <div key={message.id}>
            <strong>{message.sender.displayName}</strong>
            <p>{message.content || 'Message with attachment'}</p>
            <small>Pinned {formatDirectMessageTime(pinnedAt)}</small>
            <button className="text-button" type="button" disabled={pins.pending !== null}
              onClick={() => void pins.setPinned(message.id, false)}>Unpin</button>
          </div>
        ))}
        <button className="text-button" type="button" disabled={pins.pending !== null} onClick={() => void pins.refresh()}>Refresh</button>
      </div>
    </details>
  );
}
