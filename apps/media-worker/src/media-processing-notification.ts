import type { PoolClient } from 'pg';
import type { MediaProbeJobPayload } from '../../../packages/contracts/media-processing.js';

// Called inside the finalization transaction while the owner row is locked.
export async function notifyMediaProcessingComplete(client: PoolClient, payload: MediaProbeJobPayload): Promise<void> {
  const inserted = await client.query(
    `INSERT INTO user_notifications (user_id, kind, resource_id)
     SELECT $1, 'media_processing_complete', $2
     WHERE COALESCE((SELECT media_processing_enabled FROM user_notification_preferences WHERE user_id = $1), true)
     ON CONFLICT (user_id, kind, resource_id) DO NOTHING
     RETURNING id`,
    [payload.ownerId, payload.assetId],
  );
  if (!inserted.rowCount) return;

  await client.query(
    `INSERT INTO notification_push_outbox (user_id, kind, dedupe_bucket)
     SELECT $1, 'media_processing_complete', date_trunc('minute', now())
     WHERE EXISTS (SELECT 1 FROM notification_push_subscriptions WHERE user_id = $1)
     ON CONFLICT (user_id, kind, dedupe_bucket) DO NOTHING`,
    [payload.ownerId],
  );
}
