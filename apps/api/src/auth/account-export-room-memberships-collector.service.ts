import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { roomMembers } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportRoomMembershipsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['rooms']['memberships']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          roomId: roomMembers.roomId,
          role: roomMembers.role,
          isFavorite: roomMembers.isFavorite,
          joinedAt: roomMembers.joinedAt,
        })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId))
        .orderBy(asc(roomMembers.joinedAt), asc(roomMembers.roomId))
        .limit(limit)
        .offset(offset),
      'room memberships',
    );

    return rows.map((row) => ({
      roomId: row.roomId,
      role: row.role,
      isFavorite: row.isFavorite,
      joinedAt: row.joinedAt.toISOString(),
    }));
  }
}
