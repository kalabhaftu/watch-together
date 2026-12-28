import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const uuid = { type: 'string', format: 'uuid' };
const sourceUrl = {
  type: 'string', format: 'uri', maxLength: 2048,
  description: 'Absolute HTTPS URL without credentials. HTTP localhost is allowed in development. The UTF-8 limit is 2048 bytes.',
};
const title = { type: 'string', description: 'Optional plain text, trimmed to at most 120 characters and 480 UTF-8 bytes.' };
const create = object({ sourceUrl, title }, ['sourceUrl']);
const itemProperties = { id: uuid, sourceUrl, title: { type: 'string', maxLength: 120 }, addedAt: { type: 'string', format: 'date-time' } };
const personalItem = object(itemProperties);
const roomItem = object({ ...itemProperties, roomId: uuid, addedByUserId: uuid });
const removed = object({ removed: { type: 'boolean', enum: [true] } });

export const watchlistContracts: Record<string, OperationContract> = {
  'PersonalWatchlistController.list': { response: object({ items: { type: 'array', maxItems: 250, items: personalItem } }) },
  'PersonalWatchlistController.add': { body: create, response: object({ item: personalItem }) },
  'PersonalWatchlistController.remove': { noBody: true, response: removed },
  'WatchlistController.list': {
    response: object({ items: { type: 'array', maxItems: 100, items: roomItem } }),
    supportsNotModified: true,
    headers: [{ name: 'If-None-Match', schema: { type: 'string' }, description: 'An authorized response ETag.' }],
  },
  'WatchlistController.add': { body: create, response: object({ item: roomItem }) },
  'WatchlistController.updateTitle': {
    body: object({ title: { type: 'string', minLength: 1, maxLength: 120, description: 'Plain text, at most 480 UTF-8 bytes after trimming.' } }),
    response: object({ item: roomItem }),
    description: 'Only the room owner or the member who added the item may update its title.',
  },
  'WatchlistController.remove': {
    noBody: true, response: removed,
    description: 'Only the room owner or the member who added the item may remove it.',
  },
};
