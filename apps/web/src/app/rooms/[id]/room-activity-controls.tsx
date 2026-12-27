'use client';

import { createPortal } from 'react-dom';
import { useEffect, useRef } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { GameController01Icon, Logout01Icon, Refresh01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import type { RoomActivityCommand, RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import styles from './room-activity-controls.module.css';

export function RoomActivityControls({ target, session, busy, roomOwner, onCommand }: {
  target: HTMLElement | null; session: RoomActivitySession; busy: boolean; roomOwner: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!target) return;
    const closeOutside = (event: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [target]);
  if (!target) return null;
  const joined = session.players.some(p => p.id === session.viewerId);
  const host = session.hostId === session.viewerId;
  if (!joined && !host && !roomOwner) return null;
  return createPortal(<details ref={menu} className={styles.menu} onKeyDown={event => {
    if (event.key === 'Escape' && menu.current?.open) {
      event.preventDefault();
      menu.current.open = false;
      menu.current.querySelector('summary')?.focus();
    }
  }}>
    <summary><HugeiconsIcon icon={GameController01Icon} size={18} aria-hidden /> Activity options</summary>
    <div onClick={event => {
      if (event.target instanceof Element && event.target.closest('button') && menu.current) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    }}>
      {joined && !host && <button disabled={busy} onClick={() => onCommand({ type: 'leave' })}><HugeiconsIcon icon={Logout01Icon} size={16} aria-hidden /> Leave activity</button>}
      {host && session.status === 'finished' && <button disabled={busy} onClick={() => onCommand({ type: 'reset' })}><HugeiconsIcon icon={Refresh01Icon} size={16} aria-hidden /> Play again</button>}
      {(host || roomOwner) && <button disabled={busy} onClick={() => onCommand({ type: 'end' })}><HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden /> End activity</button>}
    </div>
  </details>, target);
}
