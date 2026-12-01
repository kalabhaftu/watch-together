import { UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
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
      username: profiles.username,
      displayName: profiles.displayName,
      bio: profiles.bio,
    })
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!result?.emailVerifiedAt) throw new UnauthorizedException('Authentication required.');
  return {
    id: result.id,
    email: result.email,
    emailVerifiedAt: result.emailVerifiedAt,
    profile: {
      username: result.username,
      displayName: result.displayName,
      bio: result.bio,
    },
  };
}