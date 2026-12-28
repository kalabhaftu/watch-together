import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const uuid: ApiSchema = { type: 'string', format: 'uuid' };
const date: ApiSchema = { type: 'string', format: 'date-time' };
const username: ApiSchema = { type: 'string', pattern: '^[a-z0-9_]{3,24}$' };
const displayName: ApiSchema = { type: 'string', minLength: 1, maxLength: 50 };
const statusText: ApiSchema = { type: 'string', maxLength: 80, nullable: true };
const profile = { id: uuid, username, displayName };
const presence = object({
  status: { type: 'string', enum: ['online', 'offline'] }, lastSeenAt: { ...date, nullable: true },
});
const friend = object({ ...profile, createdAt: date, statusText, presence });
const request = object({ id: uuid, createdAt: date, user: object(profile) });
const block = object({ userId: uuid, username, displayName, blockedAt: date });

export const socialContracts: Record<string, OperationContract> = {
  'RecentParticipantsController.list': {
    response: object({ participants: { type: 'array', maxItems: MAX_ROOM_CAPACITY, items: object({ ...profile, lastSeenAt: date }) } }),
    description: 'Recent visible co-participants, excluding blocked accounts and guests.',
  },
  'FriendsController.list': {
    response: object({
      friends: { type: 'array', maxItems: 200, items: friend },
      incomingRequests: { type: 'array', maxItems: 100, items: request },
      outgoingRequests: { type: 'array', maxItems: 100, items: request },
    }),
  },
  'FriendsController.createRequest': {
    body: object({ username: { type: 'string', minLength: 3, maxLength: 24, pattern: '^\\s*[A-Za-z0-9_]{3,24}\\s*$' } }),
    response: object({ request }),
  },
  'FriendSearchController.search': {
    query: [{
      name: 'q', required: true,
      schema: { type: 'string', pattern: '^\\s*@?[A-Za-z0-9_]{3,24}\\s*$' },
      description: 'Exact username. An optional @ prefix and surrounding whitespace are normalized.',
    }],
    response: object({ users: { type: 'array', maxItems: 1, items: object(profile) } }),
    description: 'Returns at most one discoverable account, excluding existing relationships and blocked accounts.',
  },
  'FriendsController.acceptRequest': { noBody: true, response: object({ friend: object(profile) }) },
  'FriendsController.deleteRequest': { noBody: true },
  'FriendsController.deleteFriend': { noBody: true },
  'BlocksController.list': { response: object({ blocks: { type: 'array', maxItems: 500, items: block } }) },
  'BlocksController.block': { body: object({ userId: uuid }), response: object({ block }) },
  'BlocksController.unblock': {
    noBody: true, response: object({ removed: { type: 'boolean', enum: [true] } }),
  },
  'PresenceController.heartbeat': {
    body: object({
      roomId: { ...uuid, nullable: true }, clientId: { ...uuid, nullable: true }, leave: { type: 'boolean' },
    }, []),
    description: 'Updates presence or leaves a room lease. Leaving requires both roomId and clientId.',
  },
  'PresenceController.roomPresence': {
    response: object({ members: { type: 'array', maxItems: MAX_ROOM_CAPACITY, items: object({
      ...profile, statusText, inRoom: { type: 'boolean' }, presenceHidden: { type: 'boolean' }, presence,
    }) } }),
    description: 'Returns the authorized room roster with presence details redacted for accounts that hide presence.',
  },
};
