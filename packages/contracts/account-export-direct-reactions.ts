import { ACCOUNT_EXPORT_MAX_RECORDS, ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION, countAccountExportRecords } from './account-export';
import { readAccountExportV3, type AccountExportV3Response } from './account-export-screenings';
import { isDirectMessageReactionEmoji, isDirectMessageReactionMessageId, type DirectMessageReactionEmoji } from './direct-message-reactions';

export type AccountExportDirectMessageReaction = {
  messageId: string;
  conversationId: string;
  emoji: DirectMessageReactionEmoji;
  createdAt: string;
};

export type AccountExportV4Response = Omit<AccountExportV3Response, 'formatVersion' | 'social'> & {
  formatVersion: 4;
  social: AccountExportV3Response['social'] & { directMessageReactions: AccountExportDirectMessageReaction[] };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readReaction(value: unknown): AccountExportDirectMessageReaction | null {
  if (!isRecord(value) || Object.keys(value).length !== 4 ||
    !isDirectMessageReactionMessageId(value.messageId) || !isDirectMessageReactionMessageId(value.conversationId) ||
    !isDirectMessageReactionEmoji(value.emoji) || typeof value.createdAt !== 'string') return null;
  const time = Date.parse(value.createdAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== value.createdAt) return null;
  return { messageId: value.messageId.toLowerCase(), conversationId: value.conversationId.toLowerCase(),
    emoji: value.emoji, createdAt: value.createdAt };
}

/** Validate v4 by checking its new collection and the unchanged v3 document. */
export function readAccountExportV4(value: unknown): AccountExportV4Response | null {
  if (!isRecord(value) || value.formatVersion !== 4 || !isRecord(value.social) ||
    !Array.isArray(value.social.directMessageReactions) ||
    value.social.directMessageReactions.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION) return null;
  const reactions = value.social.directMessageReactions.map(readReaction);
  if (!reactions.every((reaction): reaction is AccountExportDirectMessageReaction => reaction !== null) ||
    new Set(reactions.map((reaction) => `${reaction.messageId}:${reaction.emoji}`)).size !== reactions.length) return null;
  const { directMessageReactions: _reactions, ...social } = value.social;
  const base = readAccountExportV3({ ...value, formatVersion: 3, social });
  if (!base || countAccountExportRecords({
    ...base, formatVersion: 2, notifications: { ...base.notifications, records: [] },
  }) + base.notifications.records.length + base.screenings.length + reactions.length > ACCOUNT_EXPORT_MAX_RECORDS) return null;
  return { ...base, formatVersion: 4, social: { ...base.social, directMessageReactions: reactions } };
}
