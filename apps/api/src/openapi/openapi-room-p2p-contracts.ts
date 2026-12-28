import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const uuid = { type: 'string', format: 'uuid' };
const fingerprint = { type: 'string', pattern: '^[0-9a-f]{64}$' };
const revision = { type: 'integer', minimum: 0 };
const signal = { oneOf: [
  object({ type: { type: 'string', enum: ['ping'] } }),
  object({ type: { type: 'string', enum: ['offer', 'answer'] }, sdp: { type: 'string', minLength: 1, maxLength: 48000 } }),
  object({ type: { type: 'string', enum: ['ice'] }, candidate: { type: 'string', maxLength: 4096 },
    sdpMid: { type: 'string', nullable: true, maxLength: 128 },
    sdpMLineIndex: { type: 'integer', nullable: true, minimum: 0, maximum: 65535 } }),
] };
const iceServer = object({
  urls: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'string', maxLength: 256 } },
  username: { type: 'string', maxLength: 160 }, credential: { type: 'string', maxLength: 256 },
}, ['urls']);

export const roomP2pContracts: Record<string, OperationContract> = {
  'RoomP2pSignalsController.send': {
    body: object({ fingerprint, revision, peerId: uuid, targetUserId: uuid, signal }),
    response: object({ sent: { type: 'boolean', enum: [true] } }),
    description: 'Relays bounded WebRTC signaling to a current room member. The viewer sends offers to the owner; the owner sends answers to the viewer. ICE and ping signals are also supported. The local file must match the current playback fingerprint and revision. Media bytes never pass through this endpoint. SDP is limited to 48,000 UTF-8 bytes.',
  },
  'RoomP2pSignalsController.receive': {
    query: [
      { name: 'fingerprint', schema: fingerprint, required: true },
      { name: 'revision', schema: revision, required: true },
      { name: 'peerId', schema: uuid, description: 'Required for viewers and omitted by the owner. Identifies the viewer signaling subscription.' },
    ],
    response: object({
      signals: { type: 'array', maxItems: 8, items: object({ peerId: uuid, senderUserId: uuid, signal }) },
      iceServers: { type: 'array', maxItems: 8, items: iceServer },
    }),
    description: 'Consumes up to eight short-lived signals for the authorized room member and returns ICE server configuration. TURN credentials, when configured, are short-lived. Redis is required for shared signaling state.',
  },
};
