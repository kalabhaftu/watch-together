import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { AdminOverview } from '../../../../packages/contracts/admin-overview.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, rooms, sharedBrowserSessions, users } from '../database/schema.js';
import { AdminAccessService, adminAccountConditions } from './admin-access.service.js';

@Injectable()
export class AdminOverviewService {
  constructor(private readonly database: DatabaseService, private readonly access: AdminAccessService) {}

  async get(userId: string): Promise<AdminOverview> {
    this.access.assertAllowedId(userId);

    // The account eligibility check and aggregates share one database snapshot.
    const [row] = await this.database.db.select({
      roomCount: sql<string>`(SELECT count(*)::text FROM ${rooms})`,
      runningBrowserSessions: sql<string>`(SELECT count(*)::text FROM ${sharedBrowserSessions}
        WHERE ${sharedBrowserSessions.status} = 'running' AND ${sharedBrowserSessions.expiresAt} > now())`,
      storedMediaBytes: sql<string>`(SELECT coalesce(sum(${mediaAssets.fileSizeBytes}::numeric +
        ${mediaAssets.subtitleBytes}::numeric + ${mediaAssets.derivedBytes}::numeric), 0)::text FROM ${mediaAssets})`,
    }).from(users).where(adminAccountConditions(userId)).limit(1);
    if (!row) throw new ForbiddenException('Administrative access required.');
    const overview = {
      roomCount: Number(row.roomCount), runningBrowserSessions: Number(row.runningBrowserSessions),
      storedMediaBytes: Number(row.storedMediaBytes),
    };
    if (Object.values(overview).some((value) => !Number.isSafeInteger(value) || value < 0)) {
      throw new ServiceUnavailableException('Administrative totals are unavailable.');
    }
    return overview;
  }
}
