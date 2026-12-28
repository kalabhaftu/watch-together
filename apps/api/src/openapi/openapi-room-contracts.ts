import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { ROOM_PLAYBACK_ACTIVITY_KINDS } from '../../../../packages/contracts/room-playback-activity.js';
import { roomActivityType } from '../database/rooms.schema.js';
import { MIN_ROOM_CAPACITY, MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';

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
export const roomResponse = object({ room: summary });
const nullableTimestamp = { ...timestamp, nullable: true };
const chatPermissions = object({ chatEnabled: boolean, canSend: boolean, canManage: boolean });
const playbackPermissions = object({ memberPlaybackEnabled: boolean, canControl: boolean, canManage: boolean });
const joinPermissions = object({ friendsOnly: boolean, canManage: boolean });
const lifecycle = object({ expiresAt: nullableTimestamp, canManage: boolean });
const moderator = object({ userId: uuid, username: { type: 'string' }, displayName: { type: 'string' }, isModerator: boolean });
const moderators = object({ canManage: boolean, isModerator: boolean, members: { type: 'array', maxItems: MAX_ROOM_CAPACITY, items: moderator } });
const cover = object({ hasCover: boolean, canManage: boolean, revision: { ...count, nullable: true } });
const inviteProperties = { id: uuid, createdAt: timestamp, expiresAt: timestamp, maxUses: count, uses: count };
const activityQuery = [
  { name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50, default: 30 } },
  { name: 'before', schema: { type: 'string', maxLength: 256 } },
];
const person = { ...object({ id: uuid, username: { type: 'string' }, displayName: { type: 'string' } }), nullable: true };
const activityEvent = object({
  id: uuid, type: { type: 'string', enum: [...roomActivityType.enumValues] }, createdAt: timestamp, actor: person, subject: person,
});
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
  'RoomsController.leave': { noBody: true },
  'RoomDeletionController.delete': { body: object({ confirmation: { type: 'string', enum: ['DELETE'] } }) },
  'RoomLinksController.createInvite': {
    body: object({
      expiresInMinutes: { type: 'integer', minimum: 1, maximum: 10080, default: 1440 },
      maxUses: { type: 'integer', minimum: 1, maximum: 50, default: 5 }, allowGuests: boolean,
    }, []),
    response: object({ invite: object({
      id: uuid, expiresAt: timestamp, maxUses: count, uses: count, inviteUrl: { type: 'string', format: 'uri' },
    }) }),
    description: 'The invitation URL is returned only when the link is created.',
  },
  'RoomCapacityController.setCapacity': {
    body: object({ maxMembers: { type: 'integer', minimum: MIN_ROOM_CAPACITY, maximum: MAX_ROOM_CAPACITY } }),
    response: object({ room: object({ id: uuid, maxMembers: count }) }),
  },
  'RoomFavoritesController.setFavorite': { body: object({ favorite: boolean }), response: roomResponse },
  'RoomLockController.setLocked': {
    body: object({ locked: boolean }), response: object({ room: object({ id: uuid, locked: boolean }) }),
  },
  'RoomMetadataController.update': {
    body: object({ name: { type: 'string', minLength: 1, maxLength: 80 }, description: { type: 'string', maxLength: 500 } }),
    response: object({ room: object({
      id: uuid, name: { type: 'string' }, description: { type: 'string' }, ownerId: uuid, createdAt: timestamp,
      memberCount: count, maxMembers: count, passwordProtected: boolean, role,
    }) }),
  },
  'RoomOwnershipController.transfer': { body: object({ userId: uuid }), response: roomResponse },
  'RoomPasswordController.update': {
    body: object({ password: { type: 'string', nullable: true, minLength: 8, maxLength: 128, writeOnly: true } }),
    response: object({ room: object({ id: uuid, passwordProtected: boolean }) }),
  },
  'RoomMembersController.remove': { noBody: true },
  'RoomBansController.list': {
    query: [{ name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50, default: 50 } }, { name: 'cursor', schema: uuid }],
    response: object({ bans: { type: 'array', maxItems: 50, items: object({
      userId: uuid, username: { type: 'string' }, displayName: { type: 'string' }, bannedAt: timestamp,
    }) }, nextCursor: { ...uuid, nullable: true } }),
  },
  'RoomBansController.ban': { noBody: true },
  'RoomBansController.unban': { noBody: true },
  'RoomJoinPermissionsController.get': { response: joinPermissions },
  'RoomJoinPermissionsController.update': { body: object({ friendsOnly: boolean }), response: joinPermissions },
  'RoomPlaybackPermissionsController.get': { response: playbackPermissions },
  'RoomPlaybackPermissionsController.update': { body: object({ memberPlaybackEnabled: boolean }), response: playbackPermissions },
  'RoomModeratorsController.get': { response: moderators },
  'RoomModeratorsController.update': { body: object({ enabled: boolean }), response: moderators },
  'RoomLifecycleController.get': { response: lifecycle },
  'RoomLifecycleController.update': {
    body: { oneOf: [object({ permanent: { ...boolean, enum: [true] } }), object({ extend: { ...boolean, enum: [true] } })] },
    response: lifecycle,
  },
  'RoomInviteManagementController.list': { response: object({ invites: { type: 'array', maxItems: 50, items: object(inviteProperties) } }) },
  'RoomInviteManagementController.listDetails': {
    response: object({ invites: { type: 'array', maxItems: 50, items: object({ ...inviteProperties, allowGuests: boolean }) } }),
  },
  'RoomInviteManagementController.revoke': { noBody: true },
  'RoomSlugsController.get': { response: object({ slug: { type: 'string', nullable: true, minLength: 3, maxLength: 48 } }) },
  'RoomSlugsController.update': {
    body: object({ slug: { type: 'string', nullable: true, minLength: 3, maxLength: 48, pattern: '^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$' } }),
    response: object({ slug: { type: 'string', nullable: true, minLength: 3, maxLength: 48 } }),
  },
  'RoomSlugsController.resolve': { response: object({ roomId: uuid }) },
  'RoomTitleColorController.get': { response: object({ roomId: uuid, color: { type: 'string', nullable: true, pattern: '^#[0-9A-Fa-f]{6}$' }, canManage: boolean }) },
  'RoomTitleColorController.update': {
    body: object({ color: { type: 'string', nullable: true, pattern: '^#[0-9A-Fa-f]{6}$' } }),
    response: object({ roomId: uuid, color: { type: 'string', nullable: true, pattern: '^#[0-9A-Fa-f]{6}$' }, canManage: boolean }),
  },
  'RoomCoversController.settings': { response: cover },
  'RoomCoversController.image': { response: { type: 'string', format: 'binary' }, responseMediaType: 'image/png' },
  'RoomCoversController.save': {
    body: { type: 'string', format: 'binary' }, bodyMediaType: 'application/octet-stream', response: cover,
    description: 'Upload a PNG of at most 512 KiB.',
  },
  'RoomCoversController.remove': { noBody: true, response: cover },
  'RoomActivityController.list': {
    query: activityQuery, response: object({ events: { type: 'array', maxItems: 50, items: activityEvent }, nextCursor: { type: 'string', nullable: true, maxLength: 256 } }),
  },
  'RoomPlaybackActivityController.list': {
    query: activityQuery, response: object({ events: { type: 'array', maxItems: 50, items: object({
      id: uuid, kind: { type: 'string', enum: [...ROOM_PLAYBACK_ACTIVITY_KINDS] },
      positionMs: { ...count, nullable: true }, createdAt: timestamp,
    }) }, nextCursor: { type: 'string', nullable: true, maxLength: 256 } }),
  },
};
