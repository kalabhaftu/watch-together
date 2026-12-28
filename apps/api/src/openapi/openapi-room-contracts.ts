import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const uuid = { type: 'string', format: 'uuid' };
const boolean = { type: 'boolean' };
const count = { type: 'integer', minimum: 0 };
const role = { type: 'string', enum: ['owner', 'member'] };
const timestamp = { type: 'string', format: 'date-time' };
const summaryProperties = {
  id: uuid, name: { type: 'string', maxLength: 80 }, ownerId: uuid, createdAt: timestamp,
  memberCount: count, maxMembers: count, passwordProtected: boolean,
  coverRevision: { ...count, nullable: true }, isFavorite: boolean, role, isModerator: boolean, unreadCount: count,
};
const summary = object(summaryProperties);
const member = object({
  userId: uuid, username: { type: 'string' }, displayName: { type: 'string' }, role,
  isModerator: boolean, joinedAt: timestamp,
});
const detail = object({
  ...summaryProperties, description: { type: 'string' }, locked: boolean,
  members: { type: 'array', items: member },
});
const roomResponse = object({ room: summary });
const externalSource = object({
  sourceUrl: { type: 'string', format: 'uri', maxLength: 2048 }, title: { type: 'string', maxLength: 120 },
}, ['sourceUrl']);

export const roomContracts: Record<string, OperationContract> = {
  'RoomBufferingPauseController.get': { response: object({ enabled: boolean, canManage: boolean }) },
  'RoomBufferingPauseController.update': {
    body: object({ enabled: boolean }), response: object({ enabled: boolean, canManage: boolean }),
    description: 'Changes the room owner’s opt-in buffering pause policy.',
  },
  'RoomBufferingPauseController.report': {
    body: object({ expectedRevision: { type: 'integer', minimum: 1, maximum: 2147483646 } }),
    response: object({ paused: boolean }),
    description: 'A room member reports sustained buffering. An enabled policy may pause the matching playback revision.',
  },
  'RoomsController.list': { response: object({ rooms: { type: 'array', items: summary } }) },
  'RoomsController.create': {
    body: object({ name: { type: 'string', minLength: 1, maxLength: 80 }, initialSource: externalSource, temporary: boolean }, ['name']),
    response: roomResponse,
  },
  'RoomsController.join': {
    body: object({ token: { type: 'string', maxLength: 43, writeOnly: true }, password: { type: 'string', maxLength: 128, writeOnly: true } }, ['token']),
    response: roomResponse,
  },
  'RoomsController.get': { response: object({ room: detail }) },
};
