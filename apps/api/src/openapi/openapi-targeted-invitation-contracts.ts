import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { roomResponse } from './openapi-room-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const roomName = { type: 'string', minLength: 1, maxLength: 80 };
const invitation = object({
  id: uuid, roomId: uuid, roomName, roomLocked: { type: 'boolean' }, passwordProtected: { type: 'boolean' },
  inviter: object({ id: uuid, username: { type: 'string', minLength: 3, maxLength: 24 }, displayName: { type: 'string' } }),
  createdAt: timestamp, expiresAt: timestamp,
});

export const targetedInvitationContracts: Record<string, OperationContract> = {
  'RoomTargetedInvitationsController.list': {
    response: object({ invitations: { type: 'array', maxItems: 100, items: invitation } }),
    description: 'Lists pending, unexpired invitations addressed to the current account.',
  },
  'RoomTargetedInvitationsController.create': {
    body: object({ roomId: uuid, recipientId: uuid }),
    response: object({ invitation: object({ id: uuid, roomId: uuid, roomName, recipientId: uuid, expiresAt: timestamp }) }),
    description: 'Invites a friend to a room when the caller has permission.',
  },
  'RoomTargetedInvitationsController.accept': {
    body: object({ password: { type: 'string', minLength: 1, maxLength: 128, writeOnly: true } }, []),
    bodyRequired: false, response: roomResponse,
    description: 'Accepts an invitation, subject to current room access and password requirements.',
  },
  'RoomTargetedInvitationsController.decline': {
    noBody: true, response: object({ updated: { type: 'boolean', enum: [true] } }),
  },
};
