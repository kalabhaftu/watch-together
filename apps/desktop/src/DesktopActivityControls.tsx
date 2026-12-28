import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Logout01Icon, Refresh01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import type { RoomActivityCommand, RoomActivitySession } from '../../../packages/contracts/room-activities';

export function DesktopActivityControls({ target, session, roomOwner, busy, onCommand }: {
  target: HTMLElement | null; session: RoomActivitySession; roomOwner: boolean; busy: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  const host = session.hostId === session.viewerId;
  const joined = session.players.some(p => p.id === session.viewerId);
  if (!target || !host && !joined && !roomOwner) return null;
  return createPortal(<div className="desktop-activity-options" role="group" aria-label="Activity controls">
    {joined && !host && <button type="button" disabled={busy} aria-label="Leave activity" title="Leave activity" onClick={() => onCommand({ type: 'leave' })}>
      <HugeiconsIcon icon={Logout01Icon} size={18} aria-hidden /><span>Leave activity</span></button>}
    {host && session.status === 'finished' && <button type="button" disabled={busy} aria-label="Play again" title="Play again" onClick={() => onCommand({ type: 'reset' })}>
      <HugeiconsIcon icon={Refresh01Icon} size={18} aria-hidden /><span>Play again</span></button>}
    {(host || roomOwner) && <button type="button" disabled={busy} className="desktop-activity-end" aria-label="End activity" title="End activity" onClick={() => onCommand({ type: 'end' })}>
      <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden /><span>End activity</span></button>}
  </div>, target);
}
