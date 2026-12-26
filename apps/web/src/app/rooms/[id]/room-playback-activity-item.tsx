import type { RoomPlaybackActivityEvent, RoomPlaybackActivityKind } from '../../../../../../packages/contracts/room-playback-activity';
import styles from './room-playback-activity-item.module.css';

const LABELS: Record<RoomPlaybackActivityKind, string> = {
  source_changed: 'Playback source changed',
  played: 'Playback started',
  paused: 'Playback paused',
  seeked: 'Playback position changed',
  rate_changed: 'Playback speed changed',
  queue_added: 'Item added to the queue',
  queue_removed: 'Item removed from the queue',
  queue_moved: 'Queue order changed',
  queue_selected: 'Queue item selected',
};

function positionLabel(ms: number) {
  const seconds = Math.floor(ms / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}

export function RoomPlaybackActivityItem({ event }: { event: RoomPlaybackActivityEvent }) {
  const time = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(event.createdAt));
  return (
    <div className={styles.item}>
      <span>{LABELS[event.kind]}</span>
      {event.positionMs !== null ? <span>· {positionLabel(event.positionMs)}</span> : null}
      <time dateTime={event.createdAt}>{time}</time>
    </div>
  );
}
