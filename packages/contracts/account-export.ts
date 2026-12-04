export const ACCOUNT_EXPORT_PAGE_SIZE = 100;
export const ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION = 1_000;
export const ACCOUNT_EXPORT_MAX_RECORDS = 10_000;
export const ACCOUNT_EXPORT_MAX_BYTES = 12 * 1024 * 1024;

export type AccountExportProfile = {
  username: string;
  displayName: string;
  bio: string | null;
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: 'auto' | 'high' | 'balanced' | 'data-saver' | 'extreme';
  createdAt: string;
  updatedAt: string;
};

export type AccountExportResponse = {
  formatVersion: 2;
  exportedAt: string;
  account: {
    id: string;
    email: string;
    emailVerifiedAt: string | null;
    createdAt: string;
    updatedAt: string;
    profile: AccountExportProfile;
  };
  sessions: Array<{
    createdAt: string;
    lastSeenAt: string;
    expiresAt: string;
    revokedAt: string | null;
  }>;
  social: {
    friendRequests: Array<{
      direction: 'sent' | 'received';
      counterpartUserId: string;
      createdAt: string;
    }>;
    friendships: Array<{ counterpartUserId: string; createdAt: string }>;
    blocks: Array<{
      direction: 'blocked' | 'blocked-by';
      counterpartUserId: string;
      createdAt: string;
    }>;
    directMessages: Array<{
      conversationId: string;
      sequence: number;
      content: string;
      createdAt: string;
      editedAt: string | null;
      deletedAt: string | null;
      replyToMessageId: string | null;
    }>;
  };
  rooms: {
    memberships: Array<{
      roomId: string;
      role: 'owner' | 'member';
      isFavorite: boolean;
      joinedAt: string;
    }>;
    authoredMessages: Array<{
      id: string;
      roomId: string;
      sequence: number;
      content: string;
      createdAt: string;
      replyToMessageId: string | null;
    }>;
    reactions: Array<{ messageId: string; roomId: string; emoji: string; createdAt: string }>;
    activity: Array<{
      roomId: string;
      sequence: number;
      type: 'room_created' | 'member_joined' | 'member_left' | 'member_removed' | 'member_banned' |
        'member_unbanned' | 'room_details_updated' | 'targeted_invite_created' | 'invite_created' |
        'invite_revoked' | 'room_locked' | 'room_unlocked' | 'capacity_changed' |
        'ownership_transferred' | 'password_set' | 'password_changed' | 'password_removed';
      relation: 'actor' | 'subject';
      createdAt: string;
    }>;
    targetedInvitations: Array<{
      direction: 'sent' | 'received';
      roomId: string;
      counterpartUserId: string;
      status: 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked';
      createdAt: string;
      expiresAt: string;
      resolvedAt: string | null;
    }>;
  };
  personal: {
    watchlist: Array<{ id: string; title: string; sourceUrl: string; addedAt: string }>;
    mediaLibrary: Array<{ id: string; fileName: string; fileSizeBytes: number; sha256: string; createdAt: string }>;
    watchHistory: Array<{
      id: string;
      title: string;
      sourceUrl: string;
      positionMs: number;
      durationMs: number;
      lastWatchedAt: string;
    }>;
  };
  notifications: {
    preferences: {
      friendRequestsEnabled: boolean;
      directMessagesEnabled: boolean;
      roomMentionsEnabled: boolean;
      roomInvitationsEnabled: boolean;
      updatedAt: string;
    } | null;
    records: Array<{
      kind: 'friend_request' | 'direct_message' | 'room_mention' | 'room_invitation';
      resourceId: string;
      actorUserId: string | null;
      unreadCount: number;
      createdAt: string;
      updatedAt: string;
      readAt: string | null;
    }>;
  };
};

export function countAccountExportRecords(exportData: AccountExportResponse): number {
  return exportData.sessions.length + exportData.social.friendRequests.length +
    exportData.social.friendships.length + exportData.social.blocks.length + exportData.social.directMessages.length +
    exportData.rooms.memberships.length + exportData.rooms.authoredMessages.length + exportData.rooms.reactions.length +
    exportData.rooms.activity.length + exportData.rooms.targetedInvitations.length + exportData.personal.watchlist.length +
    exportData.personal.mediaLibrary.length + exportData.personal.watchHistory.length + exportData.notifications.records.length;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const dataSaverModes = new Set(['auto', 'high', 'balanced', 'data-saver', 'extreme']);
const notificationKinds = new Set(['friend_request', 'direct_message', 'room_mention', 'room_invitation']);
const roomActivityTypes = new Set([
  'room_created', 'member_joined', 'member_left', 'member_removed', 'member_banned', 'member_unbanned',
  'room_details_updated', 'targeted_invite_created', 'invite_created', 'invite_revoked', 'room_locked',
  'room_unlocked', 'capacity_changed', 'ownership_transferred', 'password_set', 'password_changed', 'password_removed',
]);
const invitationStatuses = new Set(['pending', 'accepted', 'declined', 'expired', 'revoked']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

function isDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}

function isNullableDateTime(value: unknown): value is string | null {
  return value === null || isDateTime(value);
}

function isBoundedArray<T>(value: unknown, validate: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.length <= ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION && value.every(validate);
}

function isAccount(value: unknown): value is AccountExportResponse['account'] {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'email', 'emailVerifiedAt', 'createdAt', 'updatedAt', 'profile'])) return false;
  const profile = value.profile;
  return isUuid(value.id) && typeof value.email === 'string' && value.email.length <= 320 &&
    isNullableDateTime(value.emailVerifiedAt) && isDateTime(value.createdAt) && isDateTime(value.updatedAt) &&
    isRecord(profile) && hasExactKeys(profile, [
      'username', 'displayName', 'bio', 'showPresenceToFriends', 'customStatus', 'dataSaverMode', 'createdAt', 'updatedAt',
    ]) && typeof profile.username === 'string' && profile.username.length <= 24 &&
    typeof profile.displayName === 'string' && profile.displayName.length <= 50 &&
    (typeof profile.bio === 'string' || profile.bio === null) &&
    typeof profile.showPresenceToFriends === 'boolean' &&
    (typeof profile.customStatus === 'string' || profile.customStatus === null) &&
    typeof profile.dataSaverMode === 'string' && dataSaverModes.has(profile.dataSaverMode) &&
    isDateTime(profile.createdAt) && isDateTime(profile.updatedAt);
}

function isSession(value: unknown): value is AccountExportResponse['sessions'][number] {
  return isRecord(value) && hasExactKeys(value, ['createdAt', 'lastSeenAt', 'expiresAt', 'revokedAt']) &&
    isDateTime(value.createdAt) && isDateTime(value.lastSeenAt) && isDateTime(value.expiresAt) &&
    isNullableDateTime(value.revokedAt);
}

function isFriendRequest(value: unknown): value is AccountExportResponse['social']['friendRequests'][number] {
  return isRecord(value) && hasExactKeys(value, ['direction', 'counterpartUserId', 'createdAt']) &&
    (value.direction === 'sent' || value.direction === 'received') && isUuid(value.counterpartUserId) && isDateTime(value.createdAt);
}

function isFriendship(value: unknown): value is AccountExportResponse['social']['friendships'][number] {
  return isRecord(value) && hasExactKeys(value, ['counterpartUserId', 'createdAt']) &&
    isUuid(value.counterpartUserId) && isDateTime(value.createdAt);
}

function isBlock(value: unknown): value is AccountExportResponse['social']['blocks'][number] {
  return isRecord(value) && hasExactKeys(value, ['direction', 'counterpartUserId', 'createdAt']) &&
    (value.direction === 'blocked' || value.direction === 'blocked-by') && isUuid(value.counterpartUserId) && isDateTime(value.createdAt);
}

function isDirectMessage(value: unknown): value is AccountExportResponse['social']['directMessages'][number] {
  return isRecord(value) && hasExactKeys(value, ['conversationId', 'sequence', 'content', 'createdAt', 'editedAt', 'deletedAt', 'replyToMessageId']) &&
    isUuid(value.conversationId) && Number.isSafeInteger(value.sequence) && (value.sequence as number) > 0 &&
    typeof value.content === 'string' && value.content.length <= 2_000 && isDateTime(value.createdAt) &&
    (value.editedAt === null || isDateTime(value.editedAt)) &&
    (value.deletedAt === null || isDateTime(value.deletedAt)) &&
    (value.deletedAt === null ? value.content.trim().length > 0 : value.content === '') &&
    (value.replyToMessageId === null || isUuid(value.replyToMessageId));
}

function isMembership(value: unknown): value is AccountExportResponse['rooms']['memberships'][number] {
  return isRecord(value) && hasExactKeys(value, ['roomId', 'role', 'isFavorite', 'joinedAt']) &&
    isUuid(value.roomId) && (value.role === 'owner' || value.role === 'member') &&
    typeof value.isFavorite === 'boolean' && isDateTime(value.joinedAt);
}

function isRoomMessage(value: unknown): value is AccountExportResponse['rooms']['authoredMessages'][number] {
  return isRecord(value) && hasExactKeys(value, ['id', 'roomId', 'sequence', 'content', 'createdAt', 'replyToMessageId']) &&
    isUuid(value.id) && isUuid(value.roomId) && Number.isSafeInteger(value.sequence) && (value.sequence as number) > 0 &&
    typeof value.content === 'string' && value.content.length <= 2_000 && isDateTime(value.createdAt) &&
    (value.replyToMessageId === null || isUuid(value.replyToMessageId));
}

function isReaction(value: unknown): value is AccountExportResponse['rooms']['reactions'][number] {
  return isRecord(value) && hasExactKeys(value, ['messageId', 'roomId', 'emoji', 'createdAt']) &&
    isUuid(value.messageId) && isUuid(value.roomId) && typeof value.emoji === 'string' && value.emoji.length <= 8 &&
    isDateTime(value.createdAt);
}

function isRoomActivity(value: unknown): value is AccountExportResponse['rooms']['activity'][number] {
  return isRecord(value) && hasExactKeys(value, ['roomId', 'sequence', 'type', 'relation', 'createdAt']) &&
    isUuid(value.roomId) && Number.isSafeInteger(value.sequence) && (value.sequence as number) > 0 &&
    typeof value.type === 'string' && roomActivityTypes.has(value.type) &&
    (value.relation === 'actor' || value.relation === 'subject') && isDateTime(value.createdAt);
}

function isTargetedInvitation(value: unknown): value is AccountExportResponse['rooms']['targetedInvitations'][number] {
  return isRecord(value) && hasExactKeys(value, [
    'direction', 'roomId', 'counterpartUserId', 'status', 'createdAt', 'expiresAt', 'resolvedAt',
  ]) && (value.direction === 'sent' || value.direction === 'received') && isUuid(value.roomId) &&
    isUuid(value.counterpartUserId) && typeof value.status === 'string' && invitationStatuses.has(value.status) &&
    isDateTime(value.createdAt) && isDateTime(value.expiresAt) && isNullableDateTime(value.resolvedAt);
}

function isWatchlistItem(value: unknown): value is AccountExportResponse['personal']['watchlist'][number] {
  return isRecord(value) && hasExactKeys(value, ['id', 'title', 'sourceUrl', 'addedAt']) &&
    isUuid(value.id) && typeof value.title === 'string' && value.title.length <= 120 &&
    typeof value.sourceUrl === 'string' && value.sourceUrl.length <= 8_192 && isDateTime(value.addedAt);
}

function isHistoryItem(value: unknown): value is AccountExportResponse['personal']['watchHistory'][number] {
  return isRecord(value) && hasExactKeys(value, ['id', 'title', 'sourceUrl', 'positionMs', 'durationMs', 'lastWatchedAt']) &&
    isUuid(value.id) && typeof value.title === 'string' && value.title.length <= 120 &&
    typeof value.sourceUrl === 'string' && value.sourceUrl.length <= 8_192 &&
    Number.isSafeInteger(value.positionMs) && (value.positionMs as number) >= 0 &&
    Number.isSafeInteger(value.durationMs) && (value.durationMs as number) >= 0 && isDateTime(value.lastWatchedAt);
}

function isMediaLibraryItem(value: unknown): value is AccountExportResponse['personal']['mediaLibrary'][number] {
  return isRecord(value) && hasExactKeys(value, ['id', 'fileName', 'fileSizeBytes', 'sha256', 'createdAt']) &&
    isUuid(value.id) && typeof value.fileName === 'string' && value.fileName.length > 0 && value.fileName.length <= 180 &&
    Number.isSafeInteger(value.fileSizeBytes) && (value.fileSizeBytes as number) > 0 &&
    (value.fileSizeBytes as number) <= 2 * 1024 * 1024 * 1024 &&
    typeof value.sha256 === 'string' && /^[0-9a-f]{64}$/.test(value.sha256) && isDateTime(value.createdAt);
}

function isNotificationPreferences(value: unknown): value is NonNullable<AccountExportResponse['notifications']['preferences']> {
  return isRecord(value) && hasExactKeys(value, [
    'friendRequestsEnabled', 'directMessagesEnabled', 'roomMentionsEnabled', 'roomInvitationsEnabled', 'updatedAt',
  ]) && typeof value.friendRequestsEnabled === 'boolean' && typeof value.directMessagesEnabled === 'boolean' &&
    typeof value.roomMentionsEnabled === 'boolean' && typeof value.roomInvitationsEnabled === 'boolean' && isDateTime(value.updatedAt);
}

function isNotification(value: unknown): value is AccountExportResponse['notifications']['records'][number] {
  return isRecord(value) && hasExactKeys(value, [
    'kind', 'resourceId', 'actorUserId', 'unreadCount', 'createdAt', 'updatedAt', 'readAt',
  ]) && typeof value.kind === 'string' && notificationKinds.has(value.kind) && isUuid(value.resourceId) &&
    (value.actorUserId === null || isUuid(value.actorUserId)) && Number.isSafeInteger(value.unreadCount) &&
    (value.unreadCount as number) >= 0 && isDateTime(value.createdAt) && isDateTime(value.updatedAt) &&
    isNullableDateTime(value.readAt);
}

/** Validates the complete, versioned account export before it is downloaded. */
export function readAccountExport(value: unknown): AccountExportResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'formatVersion', 'exportedAt', 'account', 'sessions', 'social', 'rooms', 'personal', 'notifications',
  ]) || value.formatVersion !== 2 || !isDateTime(value.exportedAt) || !isAccount(value.account) ||
    !isBoundedArray(value.sessions, isSession)) return null;

  const social = value.social;
  if (!isRecord(social) || !hasExactKeys(social, ['friendRequests', 'friendships', 'blocks', 'directMessages']) ||
    !isBoundedArray(social.friendRequests, isFriendRequest) || !isBoundedArray(social.friendships, isFriendship) ||
    !isBoundedArray(social.blocks, isBlock) || !isBoundedArray(social.directMessages, isDirectMessage)) return null;

  const rooms = value.rooms;
  if (!isRecord(rooms) || !hasExactKeys(rooms, [
    'memberships', 'authoredMessages', 'reactions', 'activity', 'targetedInvitations',
  ]) || !isBoundedArray(rooms.memberships, isMembership) ||
    !isBoundedArray(rooms.authoredMessages, isRoomMessage) || !isBoundedArray(rooms.reactions, isReaction) ||
    !isBoundedArray(rooms.activity, isRoomActivity) || !isBoundedArray(rooms.targetedInvitations, isTargetedInvitation)) return null;

  const personal = value.personal;
  if (!isRecord(personal) || !hasExactKeys(personal, ['watchlist', 'mediaLibrary', 'watchHistory']) ||
    !isBoundedArray(personal.watchlist, isWatchlistItem) || !isBoundedArray(personal.mediaLibrary, isMediaLibraryItem) ||
    !isBoundedArray(personal.watchHistory, isHistoryItem)) return null;

  const notifications = value.notifications;
  if (!isRecord(notifications) || !hasExactKeys(notifications, ['preferences', 'records']) ||
    !(notifications.preferences === null || isNotificationPreferences(notifications.preferences)) ||
    !isBoundedArray(notifications.records, isNotification)) return null;

  const parsed = value as AccountExportResponse;
  if (countAccountExportRecords(parsed) > ACCOUNT_EXPORT_MAX_RECORDS) return null;
  return parsed;
}
