import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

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
const emailResponse = (urlField: string): ApiSchema => object({
  message: { type: 'string' }, [urlField]: { type: 'string', format: 'uri' },
}, ['message']);

export const identityContracts: Record<string, OperationContract> = {
  'AccountDiscoveryPrivacyController.read': { response: discoveryPrivacyResponse },
  'AccountDiscoveryPrivacyController.update': { body: discoveryPrivacy, response: discoveryPrivacyResponse },
  'AccountExportController.downloadV10': {
    description: 'Complete version 10 account export, including username discovery privacy. The export is private and is never cached.',
  },
  'AuthController.register': { response: emailResponse('verificationUrl') },
  'AuthController.resendVerification': { response: emailResponse('verificationUrl') },
  'AuthController.requestPasswordReset': { response: emailResponse('resetUrl') },
  'AuthController.resetPassword': { response: messageResponse },
  'AuthController.verifyEmail': { response: userResponse },
  'AuthController.login': { response: userResponse },
  'GuestAccountController.start': { response: userResponse },
  'GuestAccountController.upgrade': {
    response: object({ user, message: { type: 'string' }, verificationUrl: { type: 'string', format: 'uri' } }, ['user', 'message']),
  },
  'AccountController.currentUser': { response: userResponse },
  'AccountController.updateProfile': { response: userResponse },
};
