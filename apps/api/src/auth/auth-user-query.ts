import { UnauthorizedException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { profiles, users } from '../database/schema.js';
import type { PublicUser } from './auth.types.js';

export async function getPublicUserWith(
  query: Pick<DatabaseService['db'], 'select'>,
  userId: string,
): Promise<PublicUser> {
  const [result] = await query
    .select({
      id: users.id,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
      isAnonymous: users.isAnonymous,
      username: profiles.username,
      displayName: profiles.displayName,
      bio: profiles.bio,
    })
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (!result || (!result.isAnonymous && !result.emailVerifiedAt)) {
    throw new UnauthorizedException('Authentication required.');
  }
  return {
    id: result.id,
    email: result.email ?? '',
    emailVerifiedAt: result.emailVerifiedAt,
    isAnonymous: result.isAnonymous,
    profile: {
      username: result.username,
      displayName: result.displayName,
      bio: result.bio,
    },
  };
}
