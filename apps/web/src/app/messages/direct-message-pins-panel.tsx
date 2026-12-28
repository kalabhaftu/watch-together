'use client';

import type { useDirectMessagePins } from './use-direct-message-pins';
import styles from './direct-message-pins-panel.module.css';

export function DirectMessagePinsPanel({ pins }: { pins: ReturnType<typeof useDirectMessagePins> }) {
  return (
    <details className={styles.panel}>
      <summary>Pinned messages{pins.loaded ? ` (${pins.pins.length})` : ''}</summary>
      {pins.error && <div role="alert"><p>{pins.error}</p><button type="button" className="text-action" onClick={pins.refresh}>Refresh pins</button></div>}
      {!pins.loaded && !pins.error && <p>Loading pinned messages…</p>}
      {pins.loaded && pins.pins.length === 0 && <p>No pinned messages yet.</p>}
      {pins.pins.length > 0 && <ul>
        {pins.pins.map(({ message, pinnedAt }) => <li key={message.id}>
          <div>
            <strong>{message.sender.displayName}</strong>
            <p>{message.content || 'Message attachment'}</p>
            {message.attachments.length > 0 && <small>{message.attachments.length} attachment(s)</small>}
            <time dateTime={pinnedAt}>Pinned {new Date(pinnedAt).toLocaleDateString()}</time>
          </div>
          <button type="button" className="text-action" disabled={Boolean(pins.pending) || !pins.loaded}
            onClick={() => void pins.toggle(message, false)}>Unpin</button>
        </li>)}
      </ul>}
    </details>
  );
}
