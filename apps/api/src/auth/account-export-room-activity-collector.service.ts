import { Injectable } from '@nestjs/common';
import { asc, eq, or } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { roomActivity } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportRoomActivityCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['rooms']['activity']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          roomId: roomActivity.roomId,
          sequence: roomActivity.sequence,
          type: roomActivity.type,
          actorId: roomActivity.actorId,
          createdAt: roomActivity.createdAt,
        })
        .from(roomActivity)
        .where(or(eq(roomActivity.actorId, userId), eq(roomActivity.subjectId, userId)))
        .orderBy(asc(roomActivity.createdAt), asc(roomActivity.roomId), asc(roomActivity.sequence))
        .limit(limit)
        .offset(offset),
      'actor and subject room activity',
    );

    return rows.map((row) => ({
      roomId: row.roomId,
      sequence: row.sequence,
      type: row.type,
      relation: row.actorId === userId ? 'actor' : 'subject',
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
