import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { AdminUserList, AdminUserRevokeResult } from '../../../../packages/contracts/admin-users.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { adminUserSessionRevocations } from '../database/admin-user-session-revocations.schema.js';
import { profiles, sessions, users } from '../database/schema.js';
import { AdminAccessService } from './admin-access.service.js';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly limiter: AuthRateLimiter,
  ) {}

  async search(actorId: string, prefix: string): Promise<AdminUserList> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-user-search', actorId, 60, 60_000);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      const rows = await tx.select({
        userId: users.id,
        username: profiles.username,
        displayName: profiles.displayName,
        isGuest: users.isGuest,
        createdAt: users.createdAt,
        activeSessions: sql<number>`(select count(*)::int from ${sessions} where ${sessions.userId} = ${users.id} and ${sessions.revokedAt} is null and ${sessions.expiresAt} > now())`,
      }).from(users).innerJoin(profiles, eq(profiles.userId, users.id))
        .where(and(isNull(users.deletedAt), sql`starts_with(${profiles.username}, ${prefix})`))
        .orderBy(asc(profiles.username)).limit(50);
      return { items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) };
    });
  }

  async revokeSessions(actorId: string, targetId: string, reason: string): Promise<AdminUserRevokeResult> {
    this.access.assertAllowedId(actorId);
    if (actorId.toLowerCase() === targetId) throw new BadRequestException('You cannot revoke your own sessions here.');
    await this.limiter.consumeShared('admin-user-session-revoke', actorId, 10, 60_000);
    return this.database.db.transaction(async (tx) => {
      // Lock both accounts in a stable order to avoid deadlocks across administrators and logins.
      const locked = await tx.select({ id: users.id }).from(users)
        .where(inArray(users.id, [actorId, targetId])).orderBy(asc(users.id)).for('update');
      await this.access.lockEligibleAccount(tx, actorId);
      if (!locked.some((account) => account.id === targetId)) throw new NotFoundException('Account not found.');
      const [target] = await tx.select({ id: users.id }).from(users)
        .where(and(eq(users.id, targetId), isNull(users.deletedAt))).limit(1);
      if (!target) throw new NotFoundException('Account not found.');
      const now = new Date();
      const result = await tx.update(sessions).set({ revokedAt: now })
        .where(and(eq(sessions.userId, targetId), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)));
      const revokedSessions = result.rowCount ?? 0;
      await tx.insert(adminUserSessionRevocations).values({ actorId, targetId, reason, revokedSessions });
      return { userId: targetId, revokedSessions };
    });
  }
}
