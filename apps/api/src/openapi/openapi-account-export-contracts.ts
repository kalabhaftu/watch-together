import { dataSaverModes } from '../../../../packages/contracts/account-settings.js';
import { DIRECT_MESSAGE_REACTION_EMOJIS } from '../../../../packages/contracts/direct-message-reactions.js';
import { ROOM_REACTION_EMOJIS } from '../../../../packages/contracts/room-reactions.js';
import { ROOM_MESSAGE_REPORT_REASONS, ROOM_MESSAGE_REPORT_STATUSES } from '../../../../packages/contracts/room-message-reports.js';
import { roomActivityType } from '../database/rooms.schema.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>): ApiSchema =>
  ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = (items: ApiSchema): ApiSchema => ({ type: 'array', items, maxItems: 1000 });
const enumeration = (values: readonly (string | number)[]): ApiSchema => ({
  type: typeof values[0] === 'number' ? 'integer' : 'string', enum: [...values],
});
const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const nullableTime = { ...timestamp, nullable: true };
const nullableId = { ...uuid, nullable: true };
const boolean = { type: 'boolean' };
const text = { type: 'string' };
const count = { type: 'integer', minimum: 0 };
const direction = enumeration(['sent', 'received']);
const role = enumeration(['owner', 'member']);
const reportStatus = enumeration(ROOM_MESSAGE_REPORT_STATUSES);
const reportReason = enumeration(ROOM_MESSAGE_REPORT_REASONS);

const profile = {
  username: text, displayName: text, bio: { ...text, nullable: true },
  showPresenceToFriends: boolean, customStatus: { ...text, nullable: true },
  dataSaverMode: enumeration(dataSaverModes), createdAt: timestamp, updatedAt: timestamp,
};
const notificationPreferences = {
  ...object({
    friendRequestsEnabled: boolean, directMessagesEnabled: boolean, roomMentionsEnabled: boolean,
    roomInvitationsEnabled: boolean, updatedAt: timestamp,
  }), nullable: true,
};
const directCall = object({
  id: uuid, conversationId: uuid, callerId: uuid, calleeId: uuid,
  kind: enumeration(['audio', 'video']), status: enumeration(['ringing', 'active', 'ended', 'declined', 'missed', 'cancelled']),
  createdAt: timestamp, acceptedAt: nullableTime, endedAt: nullableTime, expiresAt: timestamp,
});
const roomReport = object({
  id: uuid, roomId: uuid, messageId: uuid, reason: reportReason, details: { ...text, nullable: true },
  status: reportStatus, createdAt: timestamp, reviewedAt: nullableTime,
});
const escalation: ApiSchema = { oneOf: [
  object({ reportId: uuid, role: enumeration(['escalator']), note: text, createdAt: timestamp }),
  object({ reportId: uuid, role: enumeration(['reviewer']), status: enumeration(['resolved', 'dismissed']), reviewedAt: timestamp }),
] };

function exportSchema(version: number): ApiSchema {
  const kinds = ['friend_request', 'direct_message', 'room_mention', 'room_invitation'];
  if (version >= 3) kinds.push('screening_reminder');
  if (version >= 7) kinds.push('missed_call');
  if (version >= 8) kinds.push('media_processing_complete');
  if (version >= 9) kinds.push('account_password_changed', 'account_email_changed');
  return object({
    formatVersion: enumeration([version]), exportedAt: timestamp,
    account: object({
      id: uuid, email: { ...text, format: 'email' }, emailVerifiedAt: nullableTime,
      createdAt: timestamp, updatedAt: timestamp,
      profile: object({ ...profile, ...(version >= 10 ? { findableByUsername: boolean } : {}) }),
    }),
    sessions: array(object({ createdAt: timestamp, lastSeenAt: timestamp, expiresAt: timestamp, revokedAt: nullableTime })),
    social: object({
      friendRequests: array(object({ direction, counterpartUserId: uuid, createdAt: timestamp })),
      friendships: array(object({ counterpartUserId: uuid, createdAt: timestamp })),
      blocks: array(object({ direction: enumeration(['blocked', 'blocked-by']), counterpartUserId: uuid, createdAt: timestamp })),
      directMessages: array(object({
        conversationId: uuid, sequence: count, content: text, createdAt: timestamp, editedAt: nullableTime,
        deletedAt: nullableTime, replyToMessageId: nullableId,
      })),
      ...(version >= 4 ? { directMessageReactions: array(object({
        messageId: uuid, conversationId: uuid, emoji: enumeration(DIRECT_MESSAGE_REACTION_EMOJIS), createdAt: timestamp,
      })) } : {}),
      ...(version >= 7 ? { directCalls: array(directCall) } : {}),
    }),
    rooms: object({
      memberships: array(object({ roomId: uuid, role, isFavorite: boolean, joinedAt: timestamp })),
      authoredMessages: array(object({ id: uuid, roomId: uuid, sequence: count, content: text, createdAt: timestamp, replyToMessageId: nullableId })),
      reactions: array(object({ messageId: uuid, roomId: uuid, emoji: enumeration(ROOM_REACTION_EMOJIS), createdAt: timestamp })),
      activity: array(object({ roomId: uuid, sequence: count, type: enumeration(roomActivityType.enumValues),
        relation: enumeration(['actor', 'subject']), createdAt: timestamp })),
      targetedInvitations: array(object({
        direction, roomId: uuid, counterpartUserId: uuid,
        status: enumeration(['pending', 'accepted', 'declined', 'expired', 'revoked']),
        createdAt: timestamp, expiresAt: timestamp, resolvedAt: nullableTime,
      })),
      ...(version >= 5 ? { messageReports: array(roomReport) } : {}),
      ...(version >= 6 ? { reportEscalations: array(escalation) } : {}),
    }),
    personal: object({
      watchlist: array(object({ id: uuid, title: text, sourceUrl: text, addedAt: timestamp })),
      mediaLibrary: array(object({ id: uuid, fileName: text, fileSizeBytes: count, sha256: { ...text, pattern: '^[a-f0-9]{64}$' }, createdAt: timestamp })),
      watchHistory: array(object({ id: uuid, title: text, sourceUrl: text, positionMs: count, durationMs: count, lastWatchedAt: timestamp })),
    }),
    notifications: object({
      preferences: notificationPreferences,
      ...(version >= 8 ? { mediaProcessingEnabled: boolean } : {}),
      ...(version >= 9 ? { accountSecurityEnabled: boolean } : {}),
      records: array(object({
        kind: enumeration(kinds), resourceId: uuid, actorUserId: nullableId, unreadCount: count,
        createdAt: timestamp, updatedAt: timestamp, readAt: nullableTime,
      })),
    }),
    ...(version >= 3 ? { screenings: array(object({
      id: uuid, roomId: uuid, title: text, startsAt: timestamp, status: enumeration(['scheduled', 'cancelled']),
      rsvp: { ...enumeration(['going', 'maybe', 'declined']), nullable: true }, ownedRoom: boolean,
    })) } : {}),
  });
}

export const accountExportContracts: Record<string, OperationContract> = Object.fromEntries(
  [2, 3, 4, 5, 6, 7, 8, 9, 10].map((version) => [
    `AccountExportController.download${version === 2 ? '' : `V${version}`}`,
    { response: exportSchema(version), description: `Private version ${version} account export. Responses are not cached.` },
  ]),
);
