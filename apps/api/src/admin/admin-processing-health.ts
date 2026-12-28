import { ServiceUnavailableException } from '@nestjs/common';
import { inArray, sql } from 'drizzle-orm';
import {
  isAdminProcessingFailureCode, type AdminProcessingFailureCode, type AdminProcessingFailures, type AdminServiceHealth,
} from '../../../../packages/contracts/admin-service-health.js';
import { MEDIA_PROCESSING_ERROR_CODES } from '../../../../packages/contracts/media-processing.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { mediaProcessingJobs } from '../database/schema.js';

/** Aggregate current jobs only. Never select owner, asset, filename, or raw worker output. */
export async function readAdminProcessingHealth(query: Pick<ApplicationDatabase, 'select'>): Promise<{
  processing: AdminServiceHealth['processing']; processingFailures: AdminProcessingFailures;
}> {
  const rows = await query.select({
    state: mediaProcessingJobs.state,
    errorCode: mediaProcessingJobs.errorCode,
    count: sql<string>`count(*)::text`,
    lastFailedAt: sql<string | null>`to_char(max(coalesce(${mediaProcessingJobs.completedAt}, ${mediaProcessingJobs.updatedAt})) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
  }).from(mediaProcessingJobs)
    .where(inArray(mediaProcessingJobs.state, ['waiting_capacity', 'queued', 'probing', 'cancel_requested', 'failed']))
    .groupBy(mediaProcessingJobs.state, mediaProcessingJobs.errorCode);

  const processing = { waiting: 0, active: 0, failed: 0 };
  const failures = new Map<AdminProcessingFailureCode, { count: number; lastFailedAt: string }>();
  let lastFailedAt: string | null = null;
  for (const row of rows) {
    const count = Number(row.count);
    if (!Number.isSafeInteger(count) || count < 0) throw new ServiceUnavailableException('Service health is unavailable.');
    if (row.state === 'waiting_capacity' || row.state === 'queued') processing.waiting += count;
    else if (row.state === 'probing' || row.state === 'cancel_requested') processing.active += count;
    else if (row.state === 'failed' && count > 0) {
      const time = row.lastFailedAt;
      if (!time || !Number.isFinite(Date.parse(time))) throw new ServiceUnavailableException('Service health is unavailable.');
      const code = isAdminProcessingFailureCode(row.errorCode) ? row.errorCode : 'unknown';
      const previous = failures.get(code);
      failures.set(code, {
        count: (previous?.count ?? 0) + count,
        lastFailedAt: previous && previous.lastFailedAt > time ? previous.lastFailedAt : time,
      });
      processing.failed += count;
      if (lastFailedAt === null || time > lastFailedAt) lastFailedAt = time;
    }
  }
  if (Object.values(processing).some((count) => !Number.isSafeInteger(count))) {
    throw new ServiceUnavailableException('Service health is unavailable.');
  }
  const byCode: AdminProcessingFailures['byCode'] = [];
  for (const code of [...MEDIA_PROCESSING_ERROR_CODES, 'unknown'] as const) {
    const failure = failures.get(code);
    if (failure) byCode.push({ code, ...failure });
  }
  return { processing, processingFailures: { lastFailedAt, byCode } };
}
