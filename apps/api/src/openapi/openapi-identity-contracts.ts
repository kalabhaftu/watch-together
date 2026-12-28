import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { dataSaverModes, youtubeControlsModes } from '../../../../packages/contracts/account-settings.js';
import { accountExportContracts } from './openapi-account-export-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const boolean = { type: 'boolean' };
const text = (maxLength: number): ApiSchema => ({ type: 'string', maxLength });
const user = object({
  id: uuid, email: text(320), emailVerifiedAt: { ...timestamp, nullable: true }, isGuest: boolean,
  profile: object({ username: text(24), displayName: text(200), bio: { type: 'string', nullable: true } }),
});
const userResponse = object({ user });
const discoveryPrivacy = object({ findableByUsername: boolean });
const discoveryPrivacyResponse = object({ discoveryPrivacy });
const messageResponse = object({ message: { type: 'string' } });
export const accountSettingsResponse = object({ settings: object({
  showPresenceToFriends: boolean, customStatus: { type: 'string', maxLength: 80, nullable: true },
  dataSaverMode: { type: 'string', enum: [...dataSaverModes] },
  youtubeControlsMode: { type: 'string', enum: [...youtubeControlsModes] },
}) });
const session = object({ id: uuid, createdAt: timestamp, expiresAt: timestamp, isCurrent: boolean });
const binary = { type: 'string', format: 'binary' };
const emailResponse = (urlField: string): ApiSchema => object({
  message: { type: 'string' }, [urlField]: { type: 'string', format: 'uri' },
}, ['message']);

export const identityContracts: Record<string, OperationContract> = {
  ...accountExportContracts,
  'AccountDeletionController.deleteAccount': { body: object({
    currentPassword: { ...text(1024), format: 'password', writeOnly: true }, confirmation: { type: 'string', enum: ['DELETE'] },
  }) },
  'GuestAccountClearController.clear': { body: object({ accountId: uuid }) },
  'AccountSessionsController.list': { response: object({
    sessions: { type: 'array', items: session, minItems: 1, maxItems: 100 }, hasMore: boolean,
  }) },
  'AccountSessionsController.mutate': { description: 'Revokes another session or all other sessions. Returns 204 with no body.', body: { oneOf: [
    object({ sessionId: uuid }), object({ revokeOtherSessions: { type: 'boolean', enum: [true] } }),
  ] } },
  'AccountController.settings': { response: accountSettingsResponse },
  'AuthController.logout': { noBody: true, description: 'Ends the current account session and clears its cookie. Returns 204 with no body.' },
  'ProfilePhotosController.save': { body: binary, bodyMediaType: 'application/octet-stream',
    response: object({ saved: { type: 'boolean', enum: [true] } }) },
  'ProfilePhotosController.remove': { noBody: true, response: object({ removed: { type: 'boolean', enum: [true] } }) },
  'ProfilePhotosController.availability': { response: object({ available: boolean }) },
  'ProfilePhotosController.get': { response: binary, responseMediaType: 'image/png' },
  'AccountDiscoveryPrivacyController.read': { response: discoveryPrivacyResponse },
  'AccountDiscoveryPrivacyController.update': { body: discoveryPrivacy, response: discoveryPrivacyResponse },
  'AuthController.register': { response: emailResponse('verificationUrl') },
  'AuthController.resendVerification': { response: emailResponse('verificationUrl') },
  'AuthController.requestPasswordReset': { response: emailResponse('resetUrl') },
  'AuthController.resetPassword': { response: messageResponse },
  'AuthController.verifyEmail': { response: userResponse },
  'AccountEmailChangeController.request': { response: messageResponse },
  'AccountEmailChangeController.confirm': { response: messageResponse,
    description: 'Confirms the email change and revokes existing account sessions.' },
  'AuthController.login': { response: userResponse },
  'GuestAccountController.start': { response: userResponse },
  'GuestAccountController.upgrade': {
    response: object({ user, message: { type: 'string' }, verificationUrl: { type: 'string', format: 'uri' } }, ['user', 'message']),
  },
  'AccountController.currentUser': { response: userResponse },
  'AccountController.updateProfile': { response: userResponse },
};
