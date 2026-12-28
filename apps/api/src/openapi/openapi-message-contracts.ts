import { MAX_MESSAGE_ATTACHMENTS, MAX_MESSAGE_ATTACHMENT_BYTES } from '../../../../packages/contracts/message-attachments.js';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../packages/contracts/room-messages.js';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../../packages/contracts/direct-messages.js';
import { MAX_ROOM_MESSAGE_SEARCH_LIMIT, MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH } from '../../../../packages/contracts/room-message-search.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}
const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const nullableTimestamp = { ...timestamp, nullable: true };
const cursor = { type: 'string', maxLength: 128 };
const attachment = object({
  id: uuid, fileName: { type: 'string', maxLength: 255 },
  mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/octet-stream'] },
  sizeBytes: { type: 'integer', minimum: 1, maximum: MAX_MESSAGE_ATTACHMENT_BYTES },
});
const sender = object({ userId: uuid, username: { type: 'string' }, displayName: { type: 'string' } });
const reply = {
  ...object({
    id: uuid, sequence: { type: 'integer' }, senderDisplayName: { type: 'string' },
    excerpt: { type: 'string', nullable: true }, attachmentCount: { type: 'integer', minimum: 0 },
  }), nullable: true,
};
const message = (scope: 'roomId' | 'conversationId'): ApiSchema => object({
  id: uuid, [scope]: uuid, sequence: { type: 'integer' }, sender,
  content: { type: 'string' }, createdAt: timestamp, editedAt: nullableTimestamp, deletedAt: nullableTimestamp,
  replyTo: reply, attachments: { type: 'array', maxItems: MAX_MESSAGE_ATTACHMENTS, items: attachment },
});
const create = (maxLength: number, room: boolean): ApiSchema => object({
  content: { type: 'string', maxLength }, clientMessageId: uuid, expectedAccountId: uuid, replyToMessageId: uuid,
  attachmentIds: { type: 'array', maxItems: MAX_MESSAGE_ATTACHMENTS, uniqueItems: true, items: uuid },
  ...(room ? { includePlaybackTime: { type: 'boolean', enum: [true] } } : {}),
}, ['content']);
const edit = (maxLength: number): ApiSchema => object({
  content: { type: 'string', minLength: 1, maxLength }, expectedAccountId: uuid,
}, ['content']);
const pageQuery = [
  { name: 'cursor', schema: cursor, description: 'Older messages. Cannot be combined with after.' },
  { name: 'after', schema: cursor, description: 'Newer messages. Cannot be combined with cursor.' },
  { name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50, default: 50 } },
];
const searchQuery = [
  { name: 'query', required: true, schema: { type: 'string', minLength: 1, maxLength: MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH } },
  { name: 'cursor', schema: { type: 'string', maxLength: 256 } },
  { name: 'limit', schema: { type: 'integer', minimum: 1, maximum: MAX_ROOM_MESSAGE_SEARCH_LIMIT, default: 20 } },
];
const roomMessage = message('roomId');
const directMessage = message('conversationId');
const messages = (item: ApiSchema): ApiSchema => ({ type: 'array', items: item });
const nextCursor = { ...cursor, nullable: true };

export const messageContracts: Record<string, OperationContract> = {
  'RoomMessagesController.postMessage': {
    body: create(MAX_ROOM_MESSAGE_LENGTH, true), response: object({ message: roomMessage }),
    description: 'Content may be empty when at least one attachment is supplied. The client message ID supports duplicate-safe retries.',
  },
  'RoomMessagesController.editMessage': { body: edit(MAX_ROOM_MESSAGE_LENGTH), response: object({ message: roomMessage }) },
  'RoomMessagesController.listMessages': {
    query: [...pageQuery, { name: 'ids', schema: { type: 'string', maxLength: 1849 }, description: 'Comma-separated unique UUIDs. Use alone.' }],
    response: object({ messages: messages(roomMessage), nextCursor, latestCursor: cursor }),
  },
  'RoomMessagesController.searchMessages': {
    query: searchQuery, response: object({ messages: messages(roomMessage), nextCursor: { type: 'string', maxLength: 256, nullable: true } }),
  },
  'DirectMessagesController.createConversation': { body: object({ userId: uuid }) },
  'DirectMessagesController.postMessage': {
    body: create(MAX_DIRECT_MESSAGE_LENGTH, false), response: object({ message: directMessage }),
    description: 'Content may be empty when at least one attachment is supplied. The client message ID supports duplicate-safe retries.',
  },
  'DirectMessagesController.editMessage': { body: edit(MAX_DIRECT_MESSAGE_LENGTH), response: object({ message: directMessage }) },
  'DirectMessagesController.listMessages': {
    query: pageQuery,
    response: object({
      messages: messages(directMessage), nextCursor, latestCursor: cursor,
      peerReadSequence: { type: 'integer', nullable: true },
    }),
  },
  'DirectMessagesController.searchMessages': {
    query: searchQuery, response: object({ messages: messages(directMessage), nextCursor: { type: 'string', maxLength: 256, nullable: true } }),
  },
  'DirectMessagesController.getChangedMessages': {
    response: object({ messages: messages(directMessage) }),
    query: [{ name: 'ids', required: true, schema: { type: 'string', maxLength: 1849 }, description: 'Comma-separated unique UUIDs.' }],
  },
};
