import { ADMIN_AUDIT_ACTIONS, ADMIN_AUDIT_PAGE_SIZE } from '../../../../packages/contracts/admin-audit.js';
import { ADMIN_FEATURE_KEYS } from '../../../../packages/contracts/admin-feature-flags.js';
import { HTTP_LATENCY_BOUNDS } from '../../../../packages/contracts/admin-http-metrics.js';
import { MEDIA_PROCESSING_ERROR_CODES } from '../../../../packages/contracts/media-processing.js';
import { ROOM_MESSAGE_REPORT_REASONS } from '../../../../packages/contracts/room-message-reports.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const boolean = { type: 'boolean' };
const count = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const revision = { type: 'integer', minimum: 0, maximum: 2147483647 };
const reason = { type: 'string', minLength: 8, maxLength: 240 };
const nullable = (schema: ApiSchema): ApiSchema => ({ ...schema, nullable: true });
const items = (schema: ApiSchema, maxItems: number): ApiSchema => ({
  type: 'array', items: schema, maxItems,
});
const list = (schema: ApiSchema, maxItems: number) => object({ items: items(schema, maxItems) });
const reasonBody = object({ reason });

const flag = object({
  key: { type: 'string', enum: [...ADMIN_FEATURE_KEYS] }, enabled: boolean, revision,
});
const room = object({
  roomId: uuid, name: { type: 'string', maxLength: 80 }, ownerId: uuid, suspended: boolean, memberCount: count,
});
const user = object({
  userId: uuid, username: { type: 'string', maxLength: 24 }, displayName: { type: 'string', maxLength: 50 },
  isGuest: boolean, createdAt: timestamp, activeSessions: count,
});
const browser = object({
  sessionId: uuid, roomId: uuid, status: { type: 'string', enum: ['starting', 'running', 'stopping'] },
  startedAt: nullable(timestamp), expiresAt: timestamp,
});
const storageLimit = object({
  configuredLimitBytes: nullable(count), effectiveLimitBytes: nullable(count),
  maximumLimitBytes: nullable(count), revision,
});
const cursor = { type: 'string', pattern: '^[A-Za-z0-9_-]{1,256}$' };
const auditEntry = object({
  id: uuid, action: { type: 'string', enum: [...ADMIN_AUDIT_ACTIONS] }, actorId: nullable(uuid),
  target: nullable({ type: 'string', maxLength: 80 }), reason: { type: 'string', maxLength: 500 },
  detail: { type: 'string', maxLength: 160 }, occurredAt: timestamp,
});
const escalation = object({
  reportId: uuid, roomId: uuid, reason: { type: 'string', enum: [...ROOM_MESSAGE_REPORT_REASONS] },
  note: { type: 'string', maxLength: 500 }, createdAt: timestamp,
});
const summary = {
  requests: count, serverErrors: count, meanMs: nullable({ type: 'number', minimum: 0 }),
  clientErrors: count, p95UpperBoundMs: nullable({ type: 'number', enum: [...HTTP_LATENCY_BOUNDS] }),
};
const metricsBase = {
  ...summary, windowSeconds: { type: 'integer', enum: [300] }, checkedAt: timestamp,
  series: { type: 'array', minItems: 5, maxItems: 5, items: object({ ...summary, startAt: timestamp, endAt: timestamp }) },
};
const instanceMetrics = object({
  ...metricsBase, scope: { type: 'string', enum: ['instance'] },
  routes: items(object({
    requests: count, serverErrors: count, meanMs: nullable({ type: 'number', minimum: 0 }),
    route: { type: 'string', maxLength: 168 },
  }), 20),
});
const clusterMetrics = object({
  ...metricsBase, scope: { type: 'string', enum: ['cluster'] },
  aggregation: { type: 'string', enum: ['best-effort'] }, bucketSeconds: { type: 'integer', enum: [10] },
  startAt: timestamp, endAt: timestamp,
});

export const adminContracts: Record<string, OperationContract> = {
  'AdminAuditController.list': {
    query: [{ name: 'cursor', schema: cursor }],
    response: object({ items: items(auditEntry, ADMIN_AUDIT_PAGE_SIZE), nextCursor: nullable(cursor) }),
  },
  'AdminBrowserTerminationsController.list': { response: list(browser, 100) },
  'AdminBrowserTerminationsController.terminate': {
    body: reasonBody, response: object({ sessionId: uuid, status: { type: 'string', enum: ['ended'] } }),
  },
  'AdminFeatureFlagsController.list': { response: list(flag, ADMIN_FEATURE_KEYS.length) },
  'AdminFeatureFlagsController.update': {
    body: object({ enabled: boolean, expectedRevision: revision, reason }), response: flag,
    description: 'The key path parameter must be a supported feature key.',
  },
  'AdminHttpMetricsController.get': { response: instanceMetrics },
  'AdminHttpMetricsController.getCluster': { response: clusterMetrics },
  'AdminOverviewController.get': {
    response: object({ roomCount: count, runningBrowserSessions: count, storedMediaBytes: count }),
  },
  'AdminOverviewController.getV2': {
    response: object({ roomCount: count, activeRoomCount: count, runningBrowserSessions: count, storedMediaBytes: count }),
    description: 'Counts active rooms using presence seen in the last 90 seconds.',
  },
  'AdminReportEscalationController.list': {
    query: [
      { name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50, default: 25 } },
      { name: 'cursor', schema: uuid },
    ],
    response: object({ items: items(escalation, 50), nextCursor: nullable(uuid) }),
  },
  'AdminReportEscalationController.review': {
    body: object({ status: { type: 'string', enum: ['resolved', 'dismissed'] } }),
    response: object({ reportId: uuid, status: { type: 'string', enum: ['open', 'resolved', 'dismissed'] } }),
  },
  'AdminRoomsController.list': {
    query: [{ name: 'q', required: true, schema: { type: 'string', minLength: 3, maxLength: 80 } }],
    response: list(room, 50),
  },
  'AdminRoomsController.suspend': { body: object({ suspended: boolean, reason }), response: room },
  'AdminServiceHealthController.get': {
    response: object({
      checkedAt: timestamp, database: { type: 'string', enum: ['ready'] },
      mediaQueue: { type: 'string', enum: ['ready', 'unavailable', 'not-configured'] },
      sharedBrowser: { type: 'string', enum: ['ready', 'unavailable', 'disabled'] },
      databasePool: object({ scope: { type: 'string', enum: ['instance'] }, maximum: count, total: count, idle: count, waiting: count }),
      processing: object({ waiting: count, active: count, failed: count }),
      processingFailures: object({
        lastFailedAt: nullable(timestamp),
        byCode: items(object({
          code: { type: 'string', enum: [...MEDIA_PROCESSING_ERROR_CODES, 'unknown'] }, count, lastFailedAt: timestamp,
        }), MEDIA_PROCESSING_ERROR_CODES.length + 1),
      }),
    }, ['checkedAt', 'database', 'mediaQueue', 'processing']),
  },
  'AdminStorageLimitController.get': { response: storageLimit },
  'AdminStorageLimitController.update': {
    body: object({ limitBytes: nullable(count), expectedRevision: revision, reason }), response: storageLimit,
  },
  'AdminUsersController.search': {
    query: [{ name: 'q', required: true, schema: { type: 'string', pattern: '^[a-z0-9_]{3,24}$' } }],
    response: list(user, 50),
  },
  'AdminUsersController.revoke': {
    body: reasonBody, response: object({ userId: uuid, revokedSessions: count }),
  },
};
