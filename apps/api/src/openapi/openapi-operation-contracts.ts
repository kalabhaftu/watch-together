import { dataSaverModes, youtubeControlsModes } from '../../../../packages/contracts/account-settings.js';
import { playbackContracts } from './openapi-playback-contracts.js';
import { messageContracts } from './openapi-message-contracts.js';
import { identityContracts } from './openapi-identity-contracts.js';
import { roomContracts } from './openapi-room-contracts.js';
import { sharedBrowserContracts } from './openapi-shared-browser-contracts.js';
import { mediaLibraryContracts } from './openapi-media-library-contracts.js';
import { screeningContracts } from './openapi-screening-contracts.js';

// Schemas describe the HTTP boundary. Runtime validators remain authoritative.
export type ApiSchema = Record<string, unknown>;

const string = (maxLength: number): ApiSchema => ({ type: 'string', maxLength });
const boolean: ApiSchema = { type: 'boolean' };
const uuid: ApiSchema = { type: 'string', format: 'uuid' };

function object(properties: Record<string, ApiSchema>, required: string[] = Object.keys(properties), additionalProperties = false): ApiSchema {
  return { type: 'object', properties, required, additionalProperties };
}

const email = string(320);
const password = { ...string(1024), format: 'password', writeOnly: true };
const token = { ...string(128), writeOnly: true };
const credentials = object({ email, password });
const externalSource = object({ sourceUrl: { ...string(2048), format: 'uri' }, title: string(120) }, ['sourceUrl']);
const enabled = object({ enabled: boolean });
const notificationPreferences = {
  friendRequests: boolean, directMessages: boolean, roomMentions: boolean, roomInvitations: boolean,
};
const tokenBody = object({ token });
const fcmToken = object({ token: { type: 'string', minLength: 32, maxLength: 4096, pattern: '^[A-Za-z0-9_:.-]+$', writeOnly: true } });

export type OperationContract = {
  body?: ApiSchema;
  bodyMediaType?: string;
  noBody?: boolean;
  response?: ApiSchema;
  responseMediaType?: string | string[];
  supportsByteRanges?: boolean;
  query?: { name: string; schema: ApiSchema; description?: string; required?: boolean }[];
  headers?: { name: string; schema: ApiSchema; description?: string; required?: boolean }[];
  description?: string;
};

const notificationQuery = ['includeScreenings', 'includeCalls', 'includeMedia', 'includeSecurity'].map((name) => ({
  name, schema: { type: 'string', enum: ['1'] },
}));

// Keys are controller and method names. Routes without a schema are still listed
// from Nest metadata and are explicitly marked as having incomplete schemas.
export const operationContracts: Record<string, OperationContract> = {
  ...playbackContracts,
  ...messageContracts,
  ...identityContracts,
  ...roomContracts,
  ...sharedBrowserContracts,
  ...mediaLibraryContracts,
  ...screeningContracts,
  'PlaybackEventsController.events': {
    responseMediaType: 'text/event-stream', response: { type: 'string' },
    description: 'Room playback, queue, chat and presence updates as server-sent events. Access is rechecked during the stream.',
  },
  'DirectMessageEventsController.eventsStream': {
    responseMediaType: 'text/event-stream', response: { type: 'string' },
    description: 'Conversation updates as server-sent events. Fetch the authorized conversation to refresh changed content.',
  },
  'DirectMessageAccountEventsController.eventsStream': {
    responseMediaType: 'text/event-stream', response: { type: 'string' },
    description: 'Account-scoped direct-message update notifications as server-sent events.',
  },
  'HealthController.live': { response: object({ status: { type: 'string', enum: ['ok'] } }) },
  'HealthController.ready': { response: object({ status: { type: 'string', enum: ['ok'] } }) },
  'AuthController.register': { body: object({ email, password, username: string(24), displayName: string(200) }) },
  'AuthController.login': { body: credentials, description: 'Creates an account session cookie on success.' },
  'AuthController.resendVerification': { body: object({ email }) },
  'AuthController.requestPasswordReset': { body: object({ email }) },
  'AuthController.resetPassword': { body: object({ token, password }) },
  'AuthController.verifyEmail': { body: tokenBody },
  'GuestAccountController.upgrade': { body: credentials },
  'AccountController.updateProfile': { body: { ...object({ username: string(24), displayName: string(200) }, []), minProperties: 1 } },
  'AccountController.updateSettings': {
    body: { ...object({
      showPresenceToFriends: boolean,
      customStatus: { type: 'string', maxLength: 80, nullable: true },
      dataSaverMode: { type: 'string', enum: [...dataSaverModes] }, youtubeControlsMode: { type: 'string', enum: [...youtubeControlsModes] },
    }, []), minProperties: 1 },
  },
  'AccountEmailChangeController.request': { body: object({ email, currentPassword: password }) },
  'AccountEmailChangeController.confirm': { body: tokenBody },
  'RoomTargetedInvitationsController.create': { body: object({ roomId: uuid, recipientId: uuid }) },
  'NotificationsController.list': {
    query: [{ name: 'page', schema: { type: 'integer', minimum: 1, maximum: 100, default: 1 } }, ...notificationQuery],
  },
  'NotificationsController.markAllRead': { query: notificationQuery },
  'NotificationsController.updatePreferences': {
    body: { ...object(notificationPreferences, []), minProperties: 1 },
  },
  'NotificationsController.updateMediaProcessingPreference': { body: enabled, response: enabled },
  'NotificationsController.updateAccountSecurityPreference': { body: enabled, response: enabled },
  'NotificationsController.mediaProcessingPreference': { response: enabled },
  'NotificationsController.accountSecurityPreference': { response: enabled },
  'FcmDeviceController.status': { response: enabled },
  'FcmDeviceController.save': { body: fcmToken, response: object({ saved: { type: 'boolean', enum: [true] } }) },
  'FcmDeviceController.remove': { body: fcmToken, response: object({ removed: { type: 'boolean', enum: [true] } }) },
};
