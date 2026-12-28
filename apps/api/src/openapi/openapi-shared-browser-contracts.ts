import {
  MAX_SHARED_BROWSER_DURATION_SECONDS, MIN_SHARED_BROWSER_DURATION_SECONDS,
  SHARED_BROWSER_SCREEN_PRESETS, SHARED_BROWSER_STATUSES,
} from '../../../../packages/contracts/shared-browser.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const uuid: ApiSchema = { type: 'string', format: 'uuid' };
const timestamp: ApiSchema = { type: 'string', format: 'date-time' };
const revision: ApiSchema = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
const cloudProfileId: ApiSchema = { type: 'string', minLength: 1, maxLength: 32, pattern: '^[a-z][a-z0-9-]{0,31}$' };
const session = object({
  id: uuid,
  roomId: uuid,
  status: { type: 'string', enum: [...SHARED_BROWSER_STATUSES] },
  controllerUserId: { ...uuid, nullable: true },
  revision,
  startedAt: { ...timestamp, nullable: true },
  expiresAt: timestamp,
});
const sessionReply = object({ session });

export const sharedBrowserContracts: Record<string, OperationContract> = {
  'SharedBrowserController.start': {
    body: object({
      requestId: uuid,
      screen: { type: 'string', enum: [...SHARED_BROWSER_SCREEN_PRESETS] },
      durationSeconds: { type: 'integer', minimum: MIN_SHARED_BROWSER_DURATION_SECONDS, maximum: MAX_SHARED_BROWSER_DURATION_SECONDS },
      cloudProfileId,
    }, ['requestId']),
    response: sessionReply,
    description: 'Starts a room browser as the room owner. Duration defaults to the configured session TTL and cannot exceed the configured maximum. An optional cloud profile must be operator-allowlisted. Reusing a request ID requires the same preset, duration and cloud profile.',
  },
  'SharedBrowserController.get': {
    response: object({ session: { ...session, nullable: true } }),
    description: 'Returns the active browser session for a room member, or null when none is active.',
  },
  'SharedBrowserController.options': {
    response: object({
      defaultDurationSeconds: { type: 'integer', minimum: 1, maximum: MAX_SHARED_BROWSER_DURATION_SECONDS },
      maximumDurationSeconds: { type: 'integer', minimum: 1, maximum: MAX_SHARED_BROWSER_DURATION_SECONDS },
      minimumDurationSeconds: { type: 'integer', minimum: MIN_SHARED_BROWSER_DURATION_SECONDS, maximum: MIN_SHARED_BROWSER_DURATION_SECONDS, nullable: true },
    }),
    description: 'Returns the configured duration limits to an authenticated room member. A null minimum means only the default is available.',
  },
  'SharedBrowserController.cloudProfiles': {
    response: object({
      profiles: { type: 'array', maxItems: 8, items: object({
        id: cloudProfileId, label: { type: 'string', minLength: 1, maxLength: 64 },
      }) },
    }),
    description: 'Returns operator-configured cloud profile labels and IDs to a room member. An empty list means no selectable profiles are available.',
  },
  'SharedBrowserController.screenPresets': {
    response: object({
      screenPresets: { type: 'array', minItems: 1, maxItems: SHARED_BROWSER_SCREEN_PRESETS.length, uniqueItems: true,
        items: { type: 'string', enum: [...SHARED_BROWSER_SCREEN_PRESETS] } },
    }),
    description: 'Returns the supervisor’s configured screen presets to an authenticated room member in ascending order.',
  },
  'SharedBrowserController.joinCredential': {
    response: object({ gatewayPath: { type: 'string', maxLength: 2048 }, expiresAt: timestamp }),
    description: 'Issues a short-lived HttpOnly gateway cookie for an authorized room member. The response contains no credential token.',
  },
  'SharedBrowserController.setController': {
    body: object({ targetUserId: { ...uuid, nullable: true }, expectedRevision: revision }),
    response: sessionReply,
    description: 'Changes or revokes control with a revision check. Only the room owner can manage control.',
  },
  'SharedBrowserController.stop': {
    response: sessionReply,
    description: 'Stops the session as the room owner and revokes its gateway grants.',
  },
};
