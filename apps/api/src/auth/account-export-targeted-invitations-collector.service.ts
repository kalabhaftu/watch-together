import { Injectable } from '@nestjs/common';
import { asc, eq, or } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { roomTargetedInvitations } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportTargetedInvitationsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
  ): Promise<AccountExportResponse['rooms']['targetedInvitations']> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query
        .select({
          roomId: roomTargetedInvitations.roomId,
          inviterId: roomTargetedInvitations.inviterId,
          inviteeId: roomTargetedInvitations.inviteeId,
          status: roomTargetedInvitations.status,
          createdAt: roomTargetedInvitations.createdAt,
          expiresAt: roomTargetedInvitations.expiresAt,
          resolvedAt: roomTargetedInvitations.resolvedAt,
        })
        .from(roomTargetedInvitations)
        .where(or(
          eq(roomTargetedInvitations.inviterId, userId),
          eq(roomTargetedInvitations.inviteeId, userId),
        ))
        .orderBy(asc(roomTargetedInvitations.createdAt), asc(roomTargetedInvitations.id))
        .limit(limit)
        .offset(offset),
      'targeted room invitations',
    );

    return rows.map((row) => ({
      direction: row.inviterId === userId ? 'sent' : 'received',
      roomId: row.roomId,
      counterpartUserId: row.inviterId === userId ? row.inviteeId : row.inviterId,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    }));
  }
}
