import type { RoomActivityEvent, RoomActivityPerson } from '../../room-activity-contract';

function personName(person: RoomActivityPerson | null, fallback: string): string {
  if (!person) return fallback;
  return person.displayName || `@${person.username}`;
}

export function roomActivityLabel(event: RoomActivityEvent): string {
  const actor = personName(event.actor, 'A room member');
  const subject = personName(event.subject, 'a room member');

  switch (event.type) {
    case 'room_created': return `${actor} created the room`;
    case 'member_joined': return `${actor} joined the room`;
    case 'member_left': return `${actor} left the room`;
    case 'member_removed': return `${actor} removed ${subject} from the room`;
    case 'member_banned': return `${actor} banned ${subject} from the room`;
    case 'member_unbanned': return `${actor} unbanned ${subject}`;
    case 'room_details_updated': return `${actor} updated room details`;
    case 'targeted_invite_created': return `${actor} invited ${subject} to the room`;
    case 'invite_created': return `${actor} created an invite link`;
    case 'invite_revoked': return `${actor} revoked an invite`;
    case 'room_locked': return `${actor} locked the room`;
    case 'room_unlocked': return `${actor} unlocked the room`;
    case 'capacity_changed': return `${actor} changed the room capacity`;
    case 'ownership_transferred': return event.subject
      ? `${actor} transferred room ownership to ${subject}`
      : `${actor} transferred room ownership`;
    case 'password_set': return `${actor} set a room password`;
    case 'password_changed': return `${actor} changed the room password`;
    case 'password_removed': return `${actor} removed the room password`;
  }
}
