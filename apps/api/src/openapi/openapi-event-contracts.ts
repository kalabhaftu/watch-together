import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { playbackResponse } from './openapi-playback-contracts.js';

const uuid = { type: 'string', format: 'uuid' };
const revision = { type: 'integer', minimum: 0 };
const boolean = { type: 'boolean' };

function object(properties: Record<string, ApiSchema>): ApiSchema {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const conversation = object({ conversationId: uuid });
const typing = object({
  userId: uuid, username: { type: 'string', minLength: 3, maxLength: 24 },
  displayName: { type: 'string', minLength: 1, maxLength: 50 }, isTyping: boolean,
});
const queue = object({
  items: { type: 'array', items: object({
    id: uuid, roomId: uuid, sourceUrl: { type: 'string' }, title: { type: 'string' },
    position: { type: 'integer', minimum: 0 }, addedAt: { type: 'string', format: 'date-time' }, addedByUserId: uuid,
  }) },
  revision, currentQueueItemId: { ...uuid, nullable: true },
});
const stream = { type: 'string', description: 'Server-sent events. Each named event carries JSON in its data field.' };
const directMessageEvents = {
  'messages-changed': conversation,
  'read-position-changed': conversation,
  'call-changed': conversation,
};

// OpenAPI 3.0 describes the wire response as text. This extension describes
// the JSON data field for each named event without implying a JSON response.
export const eventContracts: Record<string, OperationContract> = {
  'PlaybackEventsController.events': {
    responseMediaType: 'text/event-stream', response: stream,
    description: 'Room playback and activity events. A connection begins with snapshot and queue events. Event IDs are process-local and are not replay cursors. Reconnect to obtain fresh state. Membership is rechecked periodically.',
    sseEvents: {
      snapshot: playbackResponse, queue,
      messages: object({ latestMessageSequence: revision }),
      'message-change': object({ changed: { type: 'boolean', enum: [true] } }),
      'message-reactions': object({ revision }), 'message-reads': object({ revision }), members: object({ revision }),
      typing, heartbeat: object({ serverTime: { type: 'string', format: 'date-time' } }),
      'access-revoked': object({ message: { type: 'string' } }),
    },
  },
  'DirectMessageEventsController.eventsStream': {
    responseMediaType: 'text/event-stream', response: stream,
    description: 'Conversation events. Refresh authorized history and read positions after change notifications. Heartbeats are SSE comments. The session and conversation access are rechecked periodically.',
    sseEvents: {
      'messages-changed': conversation, 'read-position-changed': conversation, typing,
      'message-change': object({ conversationId: uuid, messageId: { ...uuid, nullable: true } }),
      'access-revoked': object({ message: { type: 'string' } }),
    },
  },
  'DirectMessageAccountEventsController.eventsStream': {
    responseMediaType: 'text/event-stream', response: stream,
    description: 'Account-scoped message, read-position and call change notifications. Heartbeats are SSE comments. Fetch authorized resources after notifications.',
    sseEvents: {
      ...directMessageEvents, 'access-revoked': object({ message: { type: 'string' } }),
    },
  },
};
