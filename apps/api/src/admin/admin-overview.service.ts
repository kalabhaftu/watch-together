import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { AdminOverview, AdminOverviewV2 } from '../../../../packages/contracts/admin-overview.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, roomPresenceSessions, rooms, sharedBrowserSessions, users } from '../database/schema.js';
import { AdminAccessService, adminAccountConditions } from './admin-access.service.js';

@Injectable()
export class AdminOverviewService {
  constructor(private readonly database: DatabaseService, private readonly access: AdminAccessService) {}

  async get(userId: string): Promise<AdminOverview> {
    const { activeRoomCount: _activeRoomCount, ...overview } = await this.readOverview(userId, false);
    return overview;
  }

  getV2(userId: string): Promise<AdminOverviewV2> {
    return this.readOverview(userId, true);
  }

  private async readOverview(userId: string, includeActivity: boolean): Promise<AdminOverviewV2> {
    this.access.assertAllowedId(userId);

    // The account eligibility check and aggregates share one database snapshot.
    const [row] = await this.database.db.select({
      roomCount: sql<string>`(SELECT count(*)::text FROM ${rooms})`,
      activeRoomCount: includeActivity ? sql<string>`(SELECT count(DISTINCT ${roomPresenceSessions.roomId})::text
        FROM ${roomPresenceSessions} JOIN ${users} ON ${users.id} = ${roomPresenceSessions.userId}
        WHERE ${roomPresenceSessions.lastSeenAt} >= now() - interval '90 seconds' AND ${users.deletedAt} IS NULL)`
        : sql<string>`'0'`,
      runningBrowserSessions: sql<string>`(SELECT count(*)::text FROM ${sharedBrowserSessions}
        WHERE ${sharedBrowserSessions.status} = 'running' AND ${sharedBrowserSessions.expiresAt} > now())`,
      storedMediaBytes: sql<string>`(SELECT coalesce(sum(${mediaAssets.fileSizeBytes}::numeric +
        ${mediaAssets.subtitleBytes}::numeric + ${mediaAssets.derivedBytes}::numeric), 0)::text FROM ${mediaAssets})`,
    }).from(users).where(adminAccountConditions(userId)).limit(1);
    if (!row) throw new ForbiddenException('Administrative access required.');
    const overview = {
      roomCount: Number(row.roomCount), runningBrowserSessions: Number(row.runningBrowserSessions),
      activeRoomCount: Number(row.activeRoomCount),
      storedMediaBytes: Number(row.storedMediaBytes),
    };
    if (Object.values(overview).some((value) => !Number.isSafeInteger(value) || value < 0)) {
      throw new ServiceUnavailableException('Administrative totals are unavailable.');
    }
    return overview;
  }
}
