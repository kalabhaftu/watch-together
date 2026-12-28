'use client';

import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Logout01Icon, Refresh01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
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
  return createPortal(<div className={styles.controls} role="group" aria-label="Activity controls">
    {joined && !host && <button type="button" disabled={busy} title="Leave activity" aria-label="Leave activity" onClick={() => onCommand({ type: 'leave' })}>
      <HugeiconsIcon icon={Logout01Icon} size={18} aria-hidden /><span>Leave activity</span>
    </button>}
    {host && session.status === 'finished' && <button type="button" disabled={busy} title="Play again" aria-label="Play again" onClick={() => onCommand({ type: 'reset' })}>
      <HugeiconsIcon icon={Refresh01Icon} size={18} aria-hidden /><span>Play again</span>
    </button>}
    {(host || roomOwner) && <button type="button" className={styles.end} disabled={busy} title="End activity" aria-label="End activity" onClick={() => onCommand({ type: 'end' })}>
      <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden /><span>End activity</span>
    </button>}
  </div>, target);
}
