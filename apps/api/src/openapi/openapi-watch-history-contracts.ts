import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const uuid = { type: 'string', format: 'uuid' };
const time = { type: 'integer', minimum: 0, maximum: 604800000 };
const sourceUrl = {
  type: 'string', format: 'uri', maxLength: 2048,
  description: 'Absolute HTTPS URL without credentials. HTTP localhost is allowed in development. The UTF-8 limit is 2048 bytes.',
};
const title = { type: 'string', maxLength: 120, description: 'Plain text, trimmed to at most 120 characters and 480 UTF-8 bytes.' };
const item = object({
  id: uuid, sourceUrl, title, positionMs: time, durationMs: time,
  lastWatchedAt: { type: 'string', format: 'date-time' },
});

export const watchHistoryContracts: Record<string, OperationContract> = {
  'WatchHistoryController.list': {
    response: object({ items: { type: 'array', maxItems: 500, items: item } }),
    description: 'Returns the signed-in account’s history in reverse chronological order.',
  },
  'WatchHistoryController.record': {
    body: object({ expectedAccountId: uuid, sourceUrl, title, positionMs: time, durationMs: time },
      ['expectedAccountId', 'sourceUrl', 'positionMs', 'durationMs']),
    response: object({ item }),
    description: 'Records or updates a source for the signed-in account. The expected account ID must match the session.',
  },
  'WatchHistoryController.remove': {
    noBody: true, response: object({ removed: { type: 'boolean', enum: [true] } }),
  },
  'WatchHistoryController.clear': {
    noBody: true, response: object({ cleared: { type: 'boolean', enum: [true] } }),
  },
};
