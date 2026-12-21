import { and, eq, exists, isNotNull, isNull } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { users } from '../database/schema.js';

// The outer users row is the peer. Check the caller in the same statement so a guest
// or unverified upgraded account cannot use search or request results as a directory.
export function visibleFriendshipPeer(db: ApplicationDatabase, viewerId: string) {
  const viewer = db
    .select({ id: users.id })
    .from(users)
    .where(and(
      eq(users.id, viewerId),
      eq(users.isGuest, false),
      isNotNull(users.emailVerifiedAt),
      isNull(users.deletedAt),
    ));
  return and(
    eq(users.isGuest, false),
    isNotNull(users.emailVerifiedAt),
    isNull(users.deletedAt),
    exists(viewer),
  );
}
