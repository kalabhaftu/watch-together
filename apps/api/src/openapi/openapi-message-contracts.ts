import { MAX_MESSAGE_ATTACHMENTS, MAX_MESSAGE_ATTACHMENT_BYTES } from '../../../../packages/contracts/message-attachments.js';
import { MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../packages/contracts/room-messages.js';
import { MAX_DIRECT_MESSAGE_LENGTH } from '../../../../packages/contracts/direct-messages.js';
import { MAX_DIRECT_MESSAGE_PINS } from '../../../../packages/contracts/direct-message-pins.js';
import { MAX_ROOM_MESSAGE_SEARCH_LIMIT, MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH } from '../../../../packages/contracts/room-message-search.js';
import { ROOM_REACTION_EMOJIS, MAX_ROOM_REACTION_MEMBERS, MAX_ROOM_REACTION_TYPES } from '../../../../packages/contracts/room-reactions.js';
import { ROOM_MESSAGE_REPORT_REASONS, ROOM_MESSAGE_REPORT_STATUSES } from '../../../../packages/contracts/room-message-reports.js';
import { MAX_MESSAGE_PLAYBACK_TIME_MS } from '../../../../packages/contracts/room-message-playback-time.js';
import { MAX_ROOM_MESSAGE_PINS } from '../../../../packages/contracts/room-message-pins.js';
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
const boolean = { type: 'boolean' };
const count = { type: 'integer', minimum: 0 };
const idsQuery = [{ name: 'ids', required: true, schema: { type: 'string', maxLength: 1849 }, description: 'Comma-separated unique UUIDs, up to 50.' }];
const emoji = { type: 'string', enum: [...ROOM_REACTION_EMOJIS] };
const extendedEmoji = { type: 'string', minLength: 1, maxLength: 32, description: 'One emoji grapheme.' };
const reportStatus = { type: 'string', enum: [...ROOM_MESSAGE_REPORT_STATUSES] };
const decision = { type: 'string', enum: ['resolved', 'dismissed'] };
const reaction = object({ emoji, count: { ...count, minimum: 1, maximum: MAX_ROOM_REACTION_MEMBERS }, reactedByMe: boolean });
const reactionGroup = object({ messageId: uuid, reactions: { type: 'array', maxItems: ROOM_REACTION_EMOJIS.length, items: reaction } });
const extendedReactionGroup = object({ messageId: uuid, reactions: {
  type: 'array', maxItems: MAX_ROOM_REACTION_TYPES,
  items: object({ emoji: extendedEmoji, count: { ...count, minimum: 1, maximum: MAX_ROOM_REACTION_MEMBERS }, reactedByMe: boolean }),
} });
const reportReason = { type: 'string', enum: [...ROOM_MESSAGE_REPORT_REASONS] };
const reportReview = object({
  id: uuid, messageId: uuid, messagePreview: { type: 'string', nullable: true, maxLength: 500 },
  reason: reportReason, details: { type: 'string', nullable: true, maxLength: 500 }, createdAt: timestamp,
});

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
  'RoomMessagesController.deleteMessage': { noBody: true, description: 'Deletes an authored message or a message the caller may moderate.' },
  'RoomMessagesController.messagePlaybackTimes': {
    query: idsQuery, response: object({ items: { type: 'array', maxItems: 50, items: object({
      messageId: uuid, positionMs: { ...count, maximum: MAX_MESSAGE_PLAYBACK_TIME_MS },
    }) } }),
  },
  'RoomChatClearController.clear': {
    body: object({ username: { type: 'string', nullable: true, pattern: '^[a-z0-9_]{3,24}$' } }),
    response: object({ deletedCount: { ...count, maximum: 500 }, hasMore: boolean }),
    description: 'Owner-only. A null username clears all authors. Repeat while hasMore is true.',
  },
  'RoomChatPermissionsController.get': { response: object({ chatEnabled: boolean, canSend: boolean, canManage: boolean }) },
  'RoomChatPermissionsController.update': {
    body: object({ chatEnabled: boolean }), response: object({ chatEnabled: boolean, canSend: boolean, canManage: boolean }),
  },
  'RoomMessagePinsController.listPins': {
    response: object({ pins: { type: 'array', maxItems: MAX_ROOM_MESSAGE_PINS, items: object({ message: roomMessage, pinnedAt: timestamp }) } }),
  },
  'RoomMessagePinsController.pinMessage': { noBody: true, response: object({ messageId: uuid, pinned: { ...boolean, enum: [true] } }) },
  'RoomMessagePinsController.unpinMessage': { noBody: true, response: object({ messageId: uuid, pinned: { ...boolean, enum: [false] } }) },
  'RoomMessageReadPositionsController.mark': {
    body: object({ messageId: uuid, expectedAccountId: uuid }), response: object({ sequence: count }),
  },
  'RoomMessageReadPositionsController.receipts': {
    query: idsQuery, response: object({ receipts: { type: 'array', maxItems: 50, items: object({
      messageId: uuid, readCount: { ...count, maximum: MAX_ROOM_CAPACITY - 1 },
    }) } }),
  },
  'RoomReactionsController.listMessageReactions': {
    query: [{ ...idsQuery[0]!, name: 'messageIds' }],
    response: object({ reactions: { type: 'array', maxItems: 50, items: reactionGroup } }),
  },
  'RoomReactionsController.listExtendedMessageReactions': {
    query: [{ ...idsQuery[0]!, name: 'messageIds' }],
    response: object({ reactions: { type: 'array', maxItems: 50, items: extendedReactionGroup } }),
  },
  'RoomReactionsController.setMessageReaction': {
    body: object({ emoji: extendedEmoji, active: boolean }), response: object({ messageId: uuid, emoji: extendedEmoji, active: boolean }),
  },
  'RoomTypingController.setTyping': { body: object({ isTyping: boolean }) },
  'RoomMessageReportsController.submit': {
    body: object({ reason: reportReason, details: { type: 'string', maxLength: 500 } }, ['reason']),
    response: object({ id: uuid, status: reportStatus }),
    description: 'Report details are limited to 500 UTF-8 bytes.',
  },
  'RoomMessageReportReviewController.list': {
    query: [{ name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50, default: 25 } }, { name: 'cursor', schema: uuid }],
    response: object({ reports: { type: 'array', maxItems: 50, items: reportReview }, nextCursor: { ...uuid, nullable: true } }),
  },
  'RoomMessageReportReviewController.review': { body: object({ status: decision }), response: object({ id: uuid, status: decision }) },
  'RoomMessageReportEscalationController.escalate': {
    body: object({ note: { type: 'string', minLength: 1, maxLength: 500 } }),
    response: object({ reportId: uuid, status: reportStatus }),
    description: 'The escalation note is limited to 500 UTF-8 bytes.',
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
  'DirectMessageReactionsController.list': {
    query: [{ ...idsQuery[0]!, name: 'messageIds' }],
    response: object({ reactions: { type: 'array', maxItems: 50, items: reactionGroup } }),
  },
  'DirectMessageReactionsController.listExtended': {
    query: [{ ...idsQuery[0]!, name: 'messageIds' }],
    response: object({ reactions: { type: 'array', maxItems: 50, items: extendedReactionGroup } }),
  },
  'DirectMessageReactionsController.set': {
    body: object({ emoji: extendedEmoji, active: boolean }), response: object({ messageId: uuid, emoji: extendedEmoji, active: boolean }),
  },
  'DirectMessagePinsController.listPins': {
    response: object({ pins: { type: 'array', maxItems: MAX_DIRECT_MESSAGE_PINS, items: object({ message: directMessage, pinnedAt: timestamp }) } }),
  },
  'DirectMessagePinsController.pinMessage': {
    noBody: true, response: object({ messageId: uuid, pinned: { ...boolean, enum: [true] } }),
  },
  'DirectMessagePinsController.unpinMessage': {
    noBody: true, response: object({ messageId: uuid, pinned: { ...boolean, enum: [false] } }),
  },
  'DirectMessageTypingController.setTyping': { body: object({ isTyping: boolean }) },
};
