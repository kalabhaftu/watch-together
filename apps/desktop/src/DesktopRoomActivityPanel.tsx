import { useDesktopRoomActivity } from './useDesktopRoomActivity';
import type { RoomActivityEvent, RoomActivityType } from './desktop-room-activity-contract';

function eventLabel(event: RoomActivityEvent): string {
  const actor = event.actor?.displayName ?? 'Someone';
  const subject = event.subject?.displayName ?? 'a member';
  const labels: Record<RoomActivityType, string> = {
    room_created: 'created this room',
    member_joined: 'joined the room',
    member_left: 'left the room',
    member_removed: `removed ${subject} from the room`,
    member_banned: `banned ${subject} from the room`,
    member_unbanned: `unbanned ${subject} from the room`,
    room_details_updated: 'updated the room details',
    targeted_invite_created: `invited ${subject}`,
    invite_created: 'created a reusable invite',
    invite_revoked: 'revoked a reusable invite',
    room_locked: 'locked the room',
    room_unlocked: 'unlocked the room',
    capacity_changed: 'changed the participant limit',
    ownership_transferred: `transferred ownership to ${subject}`,
    password_set: 'set a room password',
    password_changed: 'changed the room password',
    password_removed: 'removed the room password',
  };
  return `${actor} ${labels[event.type]}.`;
}

function formatEventTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function DesktopRoomActivityPanel({ roomId }: { roomId: string }) {
  const activity = useDesktopRoomActivity(roomId);

  return (
    <article className="room-activity-panel" aria-labelledby={`room-activity-title-${roomId}`} aria-busy={activity.refreshing || activity.loadingOlder}>
      <div className="room-activity-heading">
        <div>
          <p className="eyebrow">Room history</p>
          <h2 id={`room-activity-title-${roomId}`}>Activity</h2>
          <p>Room changes and membership events. Chat messages stay separate.</p>
        </div>
        <button className="text-button" type="button" onClick={() => void activity.refresh()} disabled={activity.refreshing || activity.loadingOlder}>
          {activity.refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {activity.error ? <p className="room-activity-error" role="alert">{activity.error}</p> : null}
      {activity.state === 'loading' ? <p className="room-activity-empty" role="status">Loading room activity…</p> : null}
      {activity.state === 'unavailable' ? (
        <div className="room-activity-empty" role="status">
          <p>Room activity is unavailable.</p>
          <button className="text-button" type="button" onClick={() => void activity.refresh()} disabled={activity.refreshing}>Try again</button>
        </div>
      ) : null}
      {activity.state === 'ready' && activity.events.length === 0 ? <p className="room-activity-empty">No room activity yet.</p> : null}

      {activity.events.length > 0 ? (
        <ol className="room-activity-list" aria-label="Room activity">
          {activity.events.map((event) => (
            <li className="room-activity-item" key={event.id}>
              <span className="room-activity-marker" aria-hidden="true">•</span>
              <div className="room-activity-copy">
                <p>{eventLabel(event)}</p>
                <time dateTime={event.createdAt}>{formatEventTime(event.createdAt)}</time>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {activity.hasOlder ? (
        <button className="secondary-button room-activity-more" type="button" onClick={() => void activity.loadOlder()} disabled={activity.refreshing || activity.loadingOlder}>
          {activity.loadingOlder ? 'Loading older activity…' : 'Load older activity'}
        </button>
      ) : null}
    </article>
  );
}
