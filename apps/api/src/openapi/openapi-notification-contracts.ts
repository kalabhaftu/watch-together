import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import type { NotificationKind } from '../notifications/notification.contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const boolean = { type: 'boolean' };
const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const count = { type: 'integer', minimum: 0 };
const enabled = object({ enabled: boolean });
const preferences = { friendRequests: boolean, directMessages: boolean, roomMentions: boolean, roomInvitations: boolean };
const unifiedPreferences = { ...preferences, mediaProcessing: boolean, accountSecurity: boolean };
const kinds: NotificationKind[] = [
  'friend_request', 'direct_message', 'room_mention', 'room_invitation', 'screening_reminder',
  'missed_call', 'media_processing_complete', 'account_password_changed', 'account_email_changed',
];
const actor = { ...object({ id: uuid, username: { type: 'string' }, displayName: { type: 'string' } }), nullable: true };
const notification = object({
  id: uuid, kind: { type: 'string', enum: kinds }, actor, resourceId: uuid,
  resourceName: { type: 'string', nullable: true }, unreadCount: count,
  createdAt: timestamp, updatedAt: timestamp, readAt: { ...timestamp, nullable: true },
});
const optIns = ['includeScreenings', 'includeCalls', 'includeMedia', 'includeSecurity'].map((name) => ({
  name, schema: { type: 'string', enum: ['1'] }, description: 'Include this notification category when set to 1.',
}));
const endpoint = { type: 'string', format: 'uri', maxLength: 2048, writeOnly: true };
const key = { type: 'string', minLength: 16, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$', writeOnly: true };
const subscription = object({
  endpoint, expirationTime: { type: 'number', minimum: 0, nullable: true },
  keys: object({ p256dh: key, auth: key }),
});

export const notificationContracts: Record<string, OperationContract> = {
  'UnifiedNotificationPreferencesController.read': { response: object({ preferences: object(unifiedPreferences) }) },
  'UnifiedNotificationPreferencesController.update': {
    body: { ...object(unifiedPreferences, []), minProperties: 1 },
    response: object({ preferences: object(unifiedPreferences) }),
  },
  'NotificationsController.list': {
    supportsNotModified: true,
    headers: [{ name: 'If-None-Match', schema: { type: 'string' }, description: 'ETag from a previous authorized page response.' }],
    query: [{ name: 'page', schema: { type: 'integer', minimum: 1, maximum: 100, default: 1 } }, ...optIns],
    response: object({ page: { type: 'integer', minimum: 1, maximum: 100 },
      totalPages: { type: 'integer', minimum: 0, maximum: 100 }, unreadCount: count,
      items: { type: 'array', maxItems: 20, items: notification } }),
    description: 'Lists the current account notifications. Optional categories are included only when requested. An exact matching ETag returns 304 after authorization.',
  },
  'NotificationsController.markRead': { noBody: true, response: object({ notification }) },
  'NotificationsController.markAllRead': {
    noBody: true, query: optIns, response: object({ updatedCount: count }),
    description: 'Marks visible unread notifications as read, respecting the category opt-ins.',
  },
  'NotificationsController.preferences': { response: object({ preferences: object(preferences) }) },
  'NotificationsController.updatePreferences': {
    body: { ...object(preferences, []), minProperties: 1 }, response: object({ preferences: object(preferences) }),
  },
  'NotificationsController.updateMediaProcessingPreference': { body: enabled, response: enabled },
  'NotificationsController.updateAccountSecurityPreference': { body: enabled, response: enabled },
  'NotificationsController.mediaProcessingPreference': { response: enabled },
  'NotificationsController.accountSecurityPreference': { response: enabled },
  'NotificationPushController.configForCurrentUser': {
    response: object({ enabled: boolean, applicationServerKey: { type: 'string', nullable: true } }),
    description: 'Returns the public Web Push configuration for the current account.',
  },
  'NotificationPushController.saveSubscription': { body: subscription, response: object({ saved: { ...boolean, enum: [true] } }) },
  'NotificationPushController.subscriptionStatus': {
    body: object({ endpoint }), response: object({ registered: boolean }),
  },
  'NotificationPushController.removeSubscription': {
    body: object({ endpoint }), response: object({ removed: { ...boolean, enum: [true] } }),
  },
};
