import { Injectable, UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { profiles, users } from '../database/schema.js';
import type { AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportIdentityCollectorService {
  async discoveryPrivacy(userId: string, query: AccountExportQueryExecutor): Promise<boolean> {
    const [profile] = await query
      .select({ findableByUsername: profiles.findableByUsername })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    if (!profile) throw new UnauthorizedException('Authentication required.');
    return profile.findableByUsername;
  }

  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportResponse['account']> {
    const [row] = await query
      .select({
        id: users.id,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        username: profiles.username,
        displayName: profiles.displayName,
        bio: profiles.bio,
        showPresenceToFriends: profiles.showPresenceToFriends,
        customStatus: profiles.customStatus,
        dataSaverMode: profiles.dataSaverMode,
        profileCreatedAt: profiles.createdAt,
        profileUpdatedAt: profiles.updatedAt,
      })
      .from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) throw new UnauthorizedException('Authentication required.');
    return {
      id: row.id,
      email: row.email ?? '',
      emailVerifiedAt: row.emailVerifiedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      profile: {
        username: row.username,
        displayName: row.displayName,
        bio: row.bio,
        showPresenceToFriends: row.showPresenceToFriends,
        customStatus: row.customStatus,
        dataSaverMode: row.dataSaverMode,
        createdAt: row.profileCreatedAt.toISOString(),
        updatedAt: row.profileUpdatedAt.toISOString(),
      },
    };
  }
}
