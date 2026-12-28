import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>): ApiSchema {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date-time' };
const revision = { type: 'integer', minimum: 0, maximum: 2_147_483_646 };
const sourceUrl = { type: 'string', format: 'uri', maxLength: 2048 };
const title = { type: 'string', minLength: 1, maxLength: 120 };
const queueItem = object({ id: uuid, roomId: uuid, sourceUrl, title, addedByUserId: uuid,
  addedAt: date, position: { type: 'integer', minimum: 0, maximum: 99 } });
export const roomQueueResponse = object({ items: { type: 'array', maxItems: 100, items: queueItem },
  revision, currentQueueItemId: { ...uuid, nullable: true } });
export const roomQueueItemResponse = object({ item: queueItem, revision });
const suggestion = object({ id: uuid, roomId: uuid, addedByUserId: uuid, sourceUrl, title, createdAt: date });
const suggestionResponse = object({ suggestion });

export const roomQueueContracts: Record<string, OperationContract> = {
  'RoomQueueController.getQueue': { response: roomQueueResponse },
  'RoomQueueController.addMediaAssetQueueItem': {
    noBody: true, response: roomQueueItemResponse,
    description: 'Shares an owned video with the room. Non-native originals require a ready HLS rendition.',
  },
  'RoomQueueSuggestionsController.list': { response: object({
    suggestions: { type: 'array', maxItems: 100, items: suggestion },
  }) },
  'RoomQueueSuggestionsController.create': {
    body: { type: 'object', properties: { sourceUrl, title }, required: ['sourceUrl'], additionalProperties: false },
    response: suggestionResponse,
  },
  'RoomQueueSuggestionsController.remove': { noBody: true, response: suggestionResponse },
  'RoomQueueSuggestionsController.approve': { noBody: true, response: roomQueueItemResponse },
};
