import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>): ApiSchema {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const uuid: ApiSchema = { type: 'string', format: 'uuid' };
const date: ApiSchema = { type: 'string', format: 'date-time' };
const kind: ApiSchema = { type: 'string', enum: ['audio', 'video'] };
const callProperties: Record<string, ApiSchema> = {
  id: uuid, conversationId: uuid, callerId: uuid, calleeId: uuid, kind,
  status: { type: 'string', enum: ['ringing', 'active', 'ended', 'declined', 'missed', 'cancelled'] },
  createdAt: date, acceptedAt: { ...date, nullable: true }, endedAt: { ...date, nullable: true }, expiresAt: date,
};
const call = object(callProperties);
const openCall = object({ ...callProperties, status: { type: 'string', enum: ['ringing', 'active'] } });
const activeCall = object({ ...callProperties, status: { type: 'string', enum: ['active'] } });
const callResponse = object({ call });

export const directCallContracts: Record<string, OperationContract> = {
  'DirectCallController.open': {
    response: object({ calls: { type: 'array', maxItems: 50, items: openCall } }),
    description: 'Lists the authenticated account’s ringing and active direct calls.',
  },
  'DirectCallController.current': { response: object({ call: { ...openCall, nullable: true } }) },
  'DirectCallController.start': {
    body: object({ requestId: uuid, kind }), response: callResponse,
    description: 'Starts a call for an authorized conversation. Reusing the same request ID supports safe retries.',
  },
  'DirectCallController.read': { response: callResponse },
  'DirectCallController.accept': { noBody: true, response: callResponse },
  'DirectCallController.decline': { noBody: true, response: callResponse },
  'DirectCallController.end': { noBody: true, response: callResponse },
  'DirectCallController.token': {
    noBody: true,
    response: object({
      call: activeCall,
      serverUrl: { type: 'string', format: 'uri', maxLength: 2048, description: 'LiveKit WebSocket URL.' },
      roomName: { type: 'string', pattern: '^watch-call:[0-9a-fA-F-]{36}$' },
      token: { type: 'string', minLength: 1, maxLength: 8192, readOnly: true }, expiresAt: date,
    }),
    description: 'Issues a short-lived media token for an authorized active call.',
  },
};
