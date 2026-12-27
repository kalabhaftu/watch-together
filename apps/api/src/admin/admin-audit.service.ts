import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { ADMIN_AUDIT_PAGE_SIZE, readAdminAuditPage, type AdminAuditPage } from '../../../../packages/contracts/admin-audit.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { AdminAccessService } from './admin-access.service.js';
import { type AdminAuditPosition, writeAdminAuditPosition } from './admin-audit-cursor.js';

@Injectable()
export class AdminAuditService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly limiter: AuthRateLimiter,
  ) {}

  async list(actorId: string, position: AdminAuditPosition | null): Promise<AdminAuditPage> {
    this.access.assertAllowedId(actorId);
    await this.limiter.consumeShared('admin-audit-read', actorId, 60, 60_000);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, actorId);
      const before = position ? sql`where (occurred_at, action, id) <
        (${position.occurredAt}::timestamptz, ${position.action}::text, ${position.id}::uuid)` : sql``;
      // All sources contain administrative action metadata only. Preserve PostgreSQL microseconds in the cursor.
      const result = await tx.execute(sql`
        with events as (
          select id, 'feature_flag_changed'::text as action, actor_id, key::text as target, reason,
            concat('Enabled: ', enabled, ', revision: ', revision) as detail, created_at as occurred_at
          from admin_feature_flag_events
          union all
          select id, case when suspended then 'room_suspended' else 'room_resumed' end, actor_id,
            room_id::text, reason, case when suspended then 'Room suspended' else 'Room resumed' end, created_at
          from admin_room_suspension_events
          union all
          select id, 'sessions_revoked', actor_id, target_id::text, reason,
            concat('Sessions revoked: ', revoked_sessions), created_at
          from admin_user_session_revocations
          union all
          select id, 'storage_limit_changed', actor_id, null::text, reason,
            concat('Limit bytes: ', coalesce(limit_bytes::text, 'deployment default'), ', revision: ', revision), created_at
          from admin_media_storage_limit_audit
          union all
          select id, 'browser_termination', actor_id, session_id::text, reason,
            concat('Room: ', room_id, ', outcome: ', outcome), requested_at
          from admin_browser_terminations
        )
        select id, action, actor_id as "actorId", target, reason, detail,
          to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "occurredAt"
        from events ${before}
        order by occurred_at desc, action desc, id desc
        limit ${ADMIN_AUDIT_PAGE_SIZE + 1}
      `);
      const rows: unknown[] = result.rows;
      const hasMore = rows.length > ADMIN_AUDIT_PAGE_SIZE;
      const items = hasMore ? rows.slice(0, ADMIN_AUDIT_PAGE_SIZE) : rows;
      const page = readAdminAuditPage({ items, nextCursor: null });
      if (!page) throw new ServiceUnavailableException('Audit records could not be read.');
      const last = page.items.at(-1);
      return { items: page.items, nextCursor: hasMore && last ? writeAdminAuditPosition(last) : null };
    });
  }
}
