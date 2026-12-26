import { ForbiddenException, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { users } from '../database/schema.js';
import { readAdminUserIds } from './admin-allowlist.js';

export function adminAccountConditions(userId: string) {
  return and(eq(users.id, userId), eq(users.isGuest, false), isNotNull(users.emailVerifiedAt), isNull(users.deletedAt));
}

@Injectable()
export class AdminAccessService {
  private readonly allowedIds = readAdminUserIds(process.env.ADMIN_USER_IDS);

  assertAllowedId(userId: string): void {
    if (!this.allowedIds.has(userId.toLowerCase())) throw new ForbiddenException('Administrative access required.');
  }

  async lockEligibleAccount(query: Pick<ApplicationDatabase, 'select'>, userId: string): Promise<void> {
    this.assertAllowedId(userId);
    const [user] = await query.select({ id: users.id }).from(users)
      .where(adminAccountConditions(userId)).for('share').limit(1);
    if (!user) throw new ForbiddenException('Administrative access required.');
  }
}
