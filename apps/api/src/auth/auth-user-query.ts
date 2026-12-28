import { UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNotNull, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { profiles, sessions, users } from '../database/schema.js';
import type { PublicUser } from './auth.types.js';

const publicUserFields = {
  id: users.id, email: users.email, emailVerifiedAt: users.emailVerifiedAt, isGuest: users.isGuest,
  username: profiles.username, displayName: profiles.displayName, bio: profiles.bio,
};

type PublicUserRow = Pick<typeof users.$inferSelect, 'id' | 'email' | 'emailVerifiedAt' | 'isGuest'> &
  Pick<typeof profiles.$inferSelect, 'username' | 'displayName' | 'bio'>;

function publicUser(row: PublicUserRow | undefined): PublicUser {
  if (!row) throw new UnauthorizedException('Authentication required.');
  return {
    id: row.id, email: row.email ?? '', emailVerifiedAt: row.emailVerifiedAt, isGuest: row.isGuest,
    profile: { username: row.username, displayName: row.displayName, bio: row.bio },
  };
}

export async function getPublicUserWith(
  query: Pick<DatabaseService['db'], 'select'>,
  userId: string,
): Promise<PublicUser> {
  const [result] = await query.select(publicUserFields).from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(users.id, userId), isNull(users.deletedAt))).limit(1);
  return publicUser(result);
}

/** Read the profile and validate the session in the same database snapshot. */
export async function getPublicSessionUserWith(
  query: Pick<DatabaseService['db'], 'select'>,
  tokenHash: string,
): Promise<PublicUser> {
  const [result] = await query.select(publicUserFields).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(and(
      eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()),
      or(eq(users.isGuest, true), and(isNotNull(users.email), isNotNull(users.passwordHash))),
      isNull(users.deletedAt),
    )).limit(1);
  return publicUser(result);
}
