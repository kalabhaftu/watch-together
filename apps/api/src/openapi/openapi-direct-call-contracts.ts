import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>): ApiSchema {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const uuid: ApiSchema = { type: 'string', format: 'uuid' };
const date: ApiSchema = { type: 'string', format: 'date-time' };
const kind: ApiSchema = { type: 'string', enum: ['audio', 'video'] };
const call = object({
  id: uuid, conversationId: uuid, callerId: uuid, calleeId: uuid, kind,
  status: { type: 'string', enum: ['ringing', 'active', 'ended', 'declined', 'missed', 'cancelled'] },
  createdAt: date, acceptedAt: { ...date, nullable: true }, endedAt: { ...date, nullable: true }, expiresAt: date,
});
const callResponse = object({ call });

export const directCallContracts: Record<string, OperationContract> = {
  'DirectCallController.open': {
    response: object({ calls: { type: 'array', maxItems: 50, items: call } }),
  },
  'DirectCallController.current': { response: object({ call: { ...call, nullable: true } }) },
  'DirectCallController.start': { body: object({ requestId: uuid, kind }), response: callResponse },
  'DirectCallController.read': { response: callResponse },
  'DirectCallController.accept': { noBody: true, response: callResponse },
  'DirectCallController.decline': { noBody: true, response: callResponse },
  'DirectCallController.end': { noBody: true, response: callResponse },
  'DirectCallController.token': {
    noBody: true,
    response: object({
      call, serverUrl: { type: 'string', format: 'uri' }, roomName: { type: 'string' },
      token: { type: 'string', maxLength: 8192 }, expiresAt: date,
    }),
    description: 'Issues a short-lived media token for an authorized active call.',
  },
};
