import { eq, or, sql } from 'drizzle-orm';
import { profiles } from '../database/schema.js';
import { RECENT_PARTICIPANTS_RETENTION_MS } from './recent-participant-policy.js';

// A visible recent participant can be contacted through the existing recent
// list even when they have opted out of username search.
export function requestableByUsername(requesterId: string) {
  const cutoff = new Date(Date.now() - RECENT_PARTICIPANTS_RETENTION_MS);
  return or(
    eq(profiles.findableByUsername, true),
    sql`exists (
      select 1 from recent_participants rp
      join profiles viewer on viewer.user_id = rp.user_id
      where rp.user_id = ${requesterId}::uuid
        and rp.participant_id = ${profiles.userId}
        and rp.last_seen_at >= ${cutoff}
        and viewer.show_presence_to_friends and ${profiles.showPresenceToFriends}
    )`,
  );
}
