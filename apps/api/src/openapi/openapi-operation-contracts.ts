import { dataSaverModes, youtubeControlsModes } from '../../../../packages/contracts/account-settings.js';
import { playbackContracts } from './openapi-playback-contracts.js';
import { messageContracts } from './openapi-message-contracts.js';
import { accountSettingsResponse, identityContracts } from './openapi-identity-contracts.js';
import { roomContracts } from './openapi-room-contracts.js';
import { sharedBrowserContracts } from './openapi-shared-browser-contracts.js';
import { mediaLibraryContracts } from './openapi-media-library-contracts.js';
import { screeningContracts } from './openapi-screening-contracts.js';
import { notificationContracts } from './openapi-notification-contracts.js';
import { eventContracts } from './openapi-event-contracts.js';
import { discoveryContracts } from './openapi-discovery-contracts.js';
import { watchHistoryContracts } from './openapi-watch-history-contracts.js';
import { watchlistContracts } from './openapi-watchlist-contracts.js';
import { directCallContracts } from './openapi-direct-call-contracts.js';
import { socialContracts } from './openapi-social-contracts.js';
import { mediaProcessingContracts } from './openapi-media-processing-contracts.js';
import { adminContracts } from './openapi-admin-contracts.js';
import { providerSearchContracts } from './openapi-provider-search-contracts.js';
import { roomRealtimeContracts } from './openapi-room-realtime-contracts.js';
import { roomQueueContracts } from './openapi-room-queue-contracts.js';
import { guestAccessContracts } from './openapi-guest-access-contracts.js';
import { targetedInvitationContracts } from './openapi-targeted-invitation-contracts.js';
import { messageAttachmentContracts } from './openapi-message-attachment-contracts.js';
import { roomMediaPlaybackContracts } from './openapi-room-media-playback-contracts.js';
import { roomActivityContracts } from './openapi-room-activity-contracts.js';
import { roomP2pContracts } from './openapi-room-p2p-contracts.js';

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
const tokenBody = object({ token });
const fcmToken = object({ token: { type: 'string', minLength: 32, maxLength: 4096, pattern: '^[A-Za-z0-9_:.-]+$', writeOnly: true } });

export type OperationContract = {
  body?: ApiSchema;
  bodyRequired?: boolean;
  bodyMediaType?: string;
  noBody?: boolean;
  response?: ApiSchema;
  responseMediaType?: string | string[];
  supportsByteRanges?: boolean;
  supportsNotModified?: boolean;
  query?: { name: string; schema: ApiSchema; description?: string; required?: boolean }[];
  headers?: { name: string; schema: ApiSchema; description?: string; required?: boolean }[];
  sseEvents?: Record<string, ApiSchema>;
  description?: string;
};

// Keys are controller and method names. Routes without a schema are still listed
// from Nest metadata and are explicitly marked as having incomplete schemas.
export const operationContracts: Record<string, OperationContract> = {
  ...roomP2pContracts,
  ...roomActivityContracts,
  ...roomMediaPlaybackContracts,
  ...messageAttachmentContracts,
  ...guestAccessContracts,
  ...targetedInvitationContracts,
  ...roomRealtimeContracts,
  ...roomQueueContracts,
  ...providerSearchContracts,
  ...directCallContracts,
  ...socialContracts,
  ...mediaProcessingContracts,
  ...adminContracts,
  ...playbackContracts,
  ...messageContracts,
  ...identityContracts,
  ...roomContracts,
  ...sharedBrowserContracts,
  ...mediaLibraryContracts,
  ...screeningContracts,
  ...notificationContracts,
  ...eventContracts,
  ...discoveryContracts,
  ...watchHistoryContracts,
  ...watchlistContracts,
  'HealthController.live': { response: object({ status: { type: 'string', enum: ['ok'] } }) },
  'HealthController.ready': { response: object({ status: { type: 'string', enum: ['ok'] } }) },
  'AuthController.register': { body: object({ email, password, username: string(24), displayName: string(200) }) },
  'AuthController.login': { body: credentials, description: 'Creates an account session cookie on success.' },
  'AuthController.resendVerification': { body: object({ email }) },
  'AuthController.requestPasswordReset': { body: object({ email }) },
  'AuthController.resetPassword': { body: object({ token, password }) },
  'AuthController.verifyEmail': { body: tokenBody },
  'GuestAccountController.upgrade': { body: credentials },
  'AccountController.updateProfile': { ...identityContracts['AccountController.updateProfile'], body: { ...object({ username: string(24), displayName: string(200) }, []), minProperties: 1 } },
  'AccountController.updateSettings': {
    response: accountSettingsResponse,
    body: { ...object({
      showPresenceToFriends: boolean,
      customStatus: { type: 'string', maxLength: 80, nullable: true },
      dataSaverMode: { type: 'string', enum: [...dataSaverModes] }, youtubeControlsMode: { type: 'string', enum: [...youtubeControlsModes] },
    }, []), minProperties: 1 },
  },
  'AccountEmailChangeController.request': { ...identityContracts['AccountEmailChangeController.request'], body: object({ email, currentPassword: password }) },
  'AccountEmailChangeController.confirm': { ...identityContracts['AccountEmailChangeController.confirm'], body: tokenBody },
  'FcmDeviceController.status': { response: enabled },
  'FcmDeviceController.save': { body: fcmToken, response: object({ saved: { type: 'boolean', enum: [true] } }) },
  'FcmDeviceController.remove': { body: fcmToken, response: object({ removed: { type: 'boolean', enum: [true] } }) },
};
