'use client';

import { createPortal } from 'react-dom';
import type { RoomActivityCommand, RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import styles from './room-activity-controls.module.css';

export function RoomActivityControls({ target, session, busy, roomOwner, onCommand }: {
  target: HTMLElement | null; session: RoomActivitySession; busy: boolean; roomOwner: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  if (!target) return null;
  const joined = session.players.some(p => p.id === session.viewerId);
  const host = session.hostId === session.viewerId;
  if (!joined && !host && !roomOwner) return null;
  return createPortal(<details className={styles.menu}>
    <summary>Activity options</summary>
    <div>
      {joined && !host && <button disabled={busy} onClick={() => onCommand({ type: 'leave' })}>Leave activity</button>}
      {host && session.status === 'finished' && <button disabled={busy} onClick={() => onCommand({ type: 'reset' })}>Play again</button>}
      {(host || roomOwner) && <button disabled={busy} onClick={() => onCommand({ type: 'end' })}>End activity</button>}
    </div>
  </details>, target);
}
