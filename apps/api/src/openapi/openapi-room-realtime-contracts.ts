import { MAX_ROOM_MEDIA_PICKS } from '../../../../packages/contracts/room-media-picks.js';
import { MAX_ROOM_VIEWER_PLAYHEADS } from '../../../../packages/contracts/room-viewer-playheads.js';
import { MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>): ApiSchema {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date-time' };
const boolean = { type: 'boolean' };
const revision = { type: 'integer', minimum: 0, maximum: 2_147_483_647 };
const playheadRevision = { ...revision, minimum: 1 };
const position = { type: 'integer', minimum: 0, maximum: 604_800_000 };
const fingerprint = { type: 'string', pattern: '^[0-9a-f]{64}$' };
const token = {
  serverUrl: { type: 'string', format: 'uri', maxLength: 2048 },
  roomName: { type: 'string', minLength: 1, maxLength: 128 },
  token: { type: 'string', maxLength: 8192, readOnly: true }, expiresAt: date,
};
const playheads = object({
  roomId: uuid, revision: playheadRevision,
  viewers: { type: 'array', maxItems: MAX_ROOM_VIEWER_PLAYHEADS,
    items: object({ userId: uuid, positionMs: position, observedAt: date }) },
  groupPositionMs: { ...position, nullable: true },
});
const pick = object({
  id: uuid, roomId: uuid, sourceUrl: { type: 'string', format: 'uri', maxLength: 2048 },
  title: { type: 'string', maxLength: 120 }, addedByUserId: uuid, addedAt: date,
});
const picks = object({ items: { type: 'array', maxItems: MAX_ROOM_MEDIA_PICKS, items: pick }, revision, canManage: boolean });

export const roomRealtimeContracts: Record<string, OperationContract> = {
  'RoomLiveKitController.callState': { response: object({
    available: boolean, hostPresent: boolean,
    participants: { type: 'array', maxItems: MAX_ROOM_CAPACITY, items: object({ userId: uuid, displayName: { type: 'string', maxLength: 80 } }) },
  }) },
  'RoomLiveKitController.issueRoomToken': {
    noBody: true, response: object(token), description: 'Issues a short-lived token for an authorized room member.',
  },
  'RoomLiveKitController.issuePlaybackStreamToken': {
    body: { oneOf: [
      object({ role: { type: 'string', enum: ['publisher'] }, sourceFingerprint: fingerprint }),
      object({ role: { type: 'string', enum: ['subscriber'] }, sourceFingerprint: fingerprint, streamSessionId: uuid }),
    ] },
    response: object({ ...token, role: { type: 'string', enum: ['publisher', 'subscriber'] }, sourceFingerprint: fingerprint, streamSessionId: uuid }),
  },
  'RoomLiveKitController.stopPlaybackStream': {
    body: object({ sourceFingerprint: fingerprint, streamSessionId: uuid }),
    response: object({ stopped: { type: 'boolean', enum: [true] } }),
  },
  'RoomViewerPlayheadsController.get': { response: playheads },
  'RoomViewerPlayheadsController.put': { body: object({ revision: playheadRevision, positionMs: position }), response: playheads },
  'RoomViewerPlayheadsController.clear': { noBody: true },
  'RoomMediaPicksController.get': { response: picks },
  'RoomMediaPicksController.update': {
    body: object({ itemIds: { type: 'array', maxItems: MAX_ROOM_MEDIA_PICKS, uniqueItems: true, items: uuid }, expectedRevision: revision }),
    response: picks,
  },
};
