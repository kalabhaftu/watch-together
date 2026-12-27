'use client';

import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { GameController01Icon, Logout01Icon, Refresh01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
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
    <summary><HugeiconsIcon icon={GameController01Icon} size={18} aria-hidden /> Activity options</summary>
    <div>
      {joined && !host && <button disabled={busy} onClick={() => onCommand({ type: 'leave' })}><HugeiconsIcon icon={Logout01Icon} size={16} aria-hidden /> Leave activity</button>}
      {host && session.status === 'finished' && <button disabled={busy} onClick={() => onCommand({ type: 'reset' })}><HugeiconsIcon icon={Refresh01Icon} size={16} aria-hidden /> Play again</button>}
      {(host || roomOwner) && <button disabled={busy} onClick={() => onCommand({ type: 'end' })}><HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden /> End activity</button>}
    </div>
  </details>, target);
}
