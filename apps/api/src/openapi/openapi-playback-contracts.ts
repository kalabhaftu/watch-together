import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { MAX_ROOM_QUEUE_IMPORT_ITEMS } from '../../../../packages/contracts/room-queue-import.js';
import { PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM } from '../../../../packages/contracts/room-playback.js';
import { MAX_PLAYBACK_POSITION_MS } from '../../../../packages/contracts/room-playback-completion.js';
import { roomQueueItemResponse, roomQueueResponse } from './openapi-room-queue-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const uuid = { type: 'string', format: 'uuid' };
const revision = { type: 'integer', minimum: 0 };
const url = { type: 'string', format: 'uri', maxLength: 2048 };
const title = { type: 'string', maxLength: 480 };
const source = {
  oneOf: [
    object({ kind: { type: 'string', enum: ['url'] }, url }),
    object({
      kind: { type: 'string', enum: ['local-file'] },
      fingerprint: object({
        algorithm: { type: 'string', enum: [PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM] },
        digestHex: { type: 'string', pattern: '^[0-9a-f]{64}$' },
      }),
      fileName: { type: 'string' },
    }, ['kind', 'fingerprint']),
  ],
};
const command = (name: string, extra: Record<string, ApiSchema> = {}): ApiSchema => object({
  expectedRevision: revision, command: { type: 'string', enum: [name] }, requestId: uuid, ...extra,
}, ['expectedRevision', 'command', ...Object.keys(extra)]);

const snapshot = {
  type: 'object',
  nullable: true,
  properties: {
    roomId: uuid, revision, streamSessionId: { ...uuid, nullable: true }, source, title,
    positionMs: { type: 'integer' }, isPlaying: { type: 'boolean' }, playbackRate: { type: 'number' },
    loop: { type: 'boolean' }, currentQueueItemId: { ...uuid, nullable: true },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};
export const playbackResponse = object({ playback: snapshot, serverTime: { type: 'string', format: 'date-time' } });
const externalSource = object({ sourceUrl: url, title: { type: 'string', maxLength: 120 } }, ['sourceUrl']);

export const playbackContracts: Record<string, OperationContract> = {
  'PlaybackController.getPlayback': { response: playbackResponse },
  'PlaybackController.command': {
    body: { oneOf: [
      command('load', { source, title }), command('play'), command('pause'),
      command('seek', { positionMs: { type: 'integer' } }),
      command('rate', { playbackRate: { type: 'number' } }),
      command('loop', { loop: { type: 'boolean' } }),
    ] },
    response: playbackResponse,
    description: 'Applies a revision-checked playback command. An optional version 4 requestId supports idempotency.',
  },
  'PlaybackController.complete': {
    body: object({
      expectedRevision: revision, positionMs: { type: 'integer', minimum: 0, maximum: MAX_PLAYBACK_POSITION_MS },
      requestId: uuid,
    }, ['expectedRevision', 'positionMs']),
    response: playbackResponse,
    description: 'The room owner completes a playing, non-looping source. Advances to the next queued item or pauses at the supplied end position. An optional version 4 requestId supports idempotency.',
  },
  'RoomQueueController.importQueue': {
    response: roomQueueResponse,
    body: object({
      expectedRevision: { ...revision, maximum: 2147483646 },
      items: { type: 'array', minItems: 1, maxItems: MAX_ROOM_QUEUE_IMPORT_ITEMS, items: externalSource },
    }),
  },
  'RoomQueueController.addQueueItem': {
    response: roomQueueItemResponse,
    body: object({ sourceUrl: url, title, localFileName: { type: 'string' } }, ['sourceUrl']),
  },
  'RoomQueueController.removeQueueItem': { body: object({ expectedRevision: revision }), response: roomQueueResponse },
  'RoomQueueController.moveQueueItem': {
    body: object({ expectedRevision: revision, direction: { type: 'string', enum: ['up', 'down', 'first', 'last'] } }),
    response: roomQueueResponse,
  },
};
