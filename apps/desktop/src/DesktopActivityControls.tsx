import { createPortal } from 'react-dom';
import type { RoomActivityCommand, RoomActivitySession } from '../../../packages/contracts/room-activities';

export function DesktopActivityControls({ target, session, roomOwner, busy, onCommand }: {
  target: HTMLElement | null; session: RoomActivitySession; roomOwner: boolean; busy: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  const host = session.hostId === session.viewerId;
  const joined = session.players.some(p => p.id === session.viewerId);
  if (!target || !host && !joined && !roomOwner) return null;
  return createPortal(<details className="desktop-activity-options">
    <summary>Activity options</summary>
    <div>
      {joined && !host && <button disabled={busy} onClick={() => onCommand({ type: 'leave' })}>Leave activity</button>}
      {host && session.status === 'finished' && <button disabled={busy} onClick={() => onCommand({ type: 'reset' })}>Play again</button>}
      {(host || roomOwner) && <button disabled={busy} onClick={() => onCommand({ type: 'end' })}>End activity</button>}
    </div>
  </details>, target);
}
