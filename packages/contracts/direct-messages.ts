import {
  MAX_MESSAGE_ATTACHMENTS,
  readMessageAttachmentIds,
  readMessageAttachments,
  type MessageAttachment,
} from './message-attachments';

export type DirectMessagePeer = { id: string; username: string; displayName: string; isDeleted: boolean };

export type DirectMessageSummary = {
  id: string;
  peer: DirectMessagePeer;
  unreadCount: number;
  lastMessage: null | {
    id: string;
    senderId: string;
    content: string;
    createdAt: string;
    sequence: number;
    editedAt: string | null;
    deletedAt: string | null;
    attachmentCount: number;
  };
};

export type DirectMessage = {
  id: string;
  conversationId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  replyTo: DirectMessageReplyPreview | null;
  attachments: MessageAttachment[];
};

export type DirectMessageReplyPreview = {
  id: string;
  sequence: number;
  senderDisplayName: string;
  excerpt: string | null;
  attachmentCount: number;
};

export type DirectMessagePage = {
  messages: DirectMessage[];
  nextCursor: string | null;
  latestCursor: string;
  peerReadSequence: number | null;
};

export type DirectMessageCreateRequest = {
  content: string;
  clientMessageId?: string;
  expectedAccountId?: string;
  replyToMessageId?: string;
  attachmentIds?: string[];
};

export type DirectMessageEditRequest = {
  content: string;
  expectedAccountId?: string;
};

export type DirectMessageTypingRequest = { isTyping: boolean };

export type DirectMessageTypingEvent = {
  userId: string;
  username: string;
  displayName: string;
  isTyping: boolean;
};

/** A content-free wake-up; clients fetch authorized message history separately. */
export type DirectMessageMessagesChangedEvent = { conversationId: string };

/** Announces that the peer has advanced their read position; clients fetch the authorized page again. */
export type DirectMessageReadPositionChangedEvent = { conversationId: string };

/** Identifies a message to refresh, or requests a loaded-history resync when messageId is null. */
export type DirectMessageMessageChangeEvent = { conversationId: string; messageId: string | null };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURSOR_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const MAX_DIRECT_MESSAGE_LENGTH = 2_000;
export const MAX_DIRECT_MESSAGE_REPLY_EXCERPT = 160;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function validNullableDate(value: unknown): value is string | null {
  return value === null || validDate(value);
}

export function isValidDirectMessageContent(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0') &&
    Array.from(value).length >= 1 && Array.from(value).length <= MAX_DIRECT_MESSAGE_LENGTH &&
    new TextEncoder().encode(value).byteLength <= MAX_DIRECT_MESSAGE_LENGTH * 4;
}

export function readDirectMessageCreateRequest(value: unknown): DirectMessageCreateRequest | null {
  if (!isRecord(value) || !Object.hasOwn(value, 'content')) return null;
  if (Object.keys(value).some((key) => !['content', 'clientMessageId', 'expectedAccountId', 'replyToMessageId', 'attachmentIds'].includes(key))) return null;
  const attachmentIds = value.attachmentIds === undefined ? undefined : readMessageAttachmentIds(value.attachmentIds);
  if (attachmentIds === null || (!isValidDirectMessageContent(value.content) && !(value.content === '' && (attachmentIds?.length ?? 0) > 0))) return null;
  const { clientMessageId, expectedAccountId, replyToMessageId } = value;
  if (
    (clientMessageId !== undefined && (typeof clientMessageId !== 'string' || !UUID_PATTERN.test(clientMessageId))) ||
    (expectedAccountId !== undefined && (typeof expectedAccountId !== 'string' || !UUID_PATTERN.test(expectedAccountId))) ||
    (replyToMessageId !== undefined && (typeof replyToMessageId !== 'string' || !UUID_PATTERN.test(replyToMessageId)))
  ) return null;
  return {
    content: value.content,
    ...(typeof clientMessageId === 'string' ? { clientMessageId: clientMessageId.toLowerCase() } : {}),
    ...(typeof expectedAccountId === 'string' ? { expectedAccountId: expectedAccountId.toLowerCase() } : {}),
    ...(typeof replyToMessageId === 'string' ? { replyToMessageId: replyToMessageId.toLowerCase() } : {}),
    ...(attachmentIds !== undefined ? { attachmentIds } : {}),
  };
}

export function readDirectMessageEditRequest(value: unknown): DirectMessageEditRequest | null {
  if (!isRecord(value) || !Object.hasOwn(value, 'content') ||
    Object.keys(value).some((key) => !['content', 'expectedAccountId'].includes(key)) ||
    !isValidDirectMessageContent(value.content)) return null;
  const expectedAccountId = value.expectedAccountId;
  if (expectedAccountId !== undefined && (typeof expectedAccountId !== 'string' || !UUID_PATTERN.test(expectedAccountId))) return null;
  return {
    content: value.content,
    ...(typeof expectedAccountId === 'string' ? { expectedAccountId: expectedAccountId.toLowerCase() } : {}),
  };
}

export function readDirectMessageTypingRequest(value: unknown): DirectMessageTypingRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['isTyping']) || typeof value.isTyping !== 'boolean') return null;
  return { isTyping: value.isTyping };
}

export function readDirectMessageTypingEvent(value: unknown): DirectMessageTypingEvent | null {
  if (!isRecord(value) || !hasExactKeys(value, ['userId', 'username', 'displayName', 'isTyping'])) return null;
  const { userId, username, displayName, isTyping } = value;
  return typeof userId === 'string' && UUID_PATTERN.test(userId) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length >= 1 && displayName.length <= 50 &&
    typeof isTyping === 'boolean'
    ? { userId, username, displayName, isTyping }
    : null;
}

export function readDirectMessageMessagesChangedEvent(value: unknown): DirectMessageMessagesChangedEvent | null {
  if (!isRecord(value) || !hasExactKeys(value, ['conversationId'])) return null;
  return typeof value.conversationId === 'string' && UUID_PATTERN.test(value.conversationId)
    ? { conversationId: value.conversationId.toLowerCase() }
    : null;
}

export function readDirectMessageReadPositionChangedEvent(value: unknown): DirectMessageReadPositionChangedEvent | null {
  if (!isRecord(value) || !hasExactKeys(value, ['conversationId'])) return null;
  return typeof value.conversationId === 'string' && UUID_PATTERN.test(value.conversationId)
    ? { conversationId: value.conversationId.toLowerCase() }
    : null;
}

export function readDirectMessageMessageChangeEvent(value: unknown): DirectMessageMessageChangeEvent | null {
  if (!isRecord(value) || !hasExactKeys(value, ['conversationId', 'messageId'])) return null;
  return typeof value.conversationId === 'string' && UUID_PATTERN.test(value.conversationId) &&
    (value.messageId === null || (typeof value.messageId === 'string' && UUID_PATTERN.test(value.messageId)))
    ? {
        conversationId: value.conversationId.toLowerCase(),
        messageId: typeof value.messageId === 'string' ? value.messageId.toLowerCase() : null,
      }
    : null;
}

function validPreview(value: unknown): value is string {
  return typeof value === 'string' && !value.includes('\0') && Array.from(value).length <= 240 &&
    new TextEncoder().encode(value).byteLength <= 960;
}

function readPeer(value: unknown): DirectMessagePeer | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName', 'isDeleted'])) return null;
  const { id, username, displayName, isDeleted } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length >= 1 && displayName.length <= 50 &&
    typeof isDeleted === 'boolean'
    ? { id, username, displayName, isDeleted }
    : null;
}

function readLastMessage(value: unknown): DirectMessageSummary['lastMessage'] | undefined {
  if (value === null) return null;
  if (!isRecord(value) || Object.keys(value).some((key) => ![
    'id', 'senderId', 'content', 'createdAt', 'sequence', 'editedAt', 'deletedAt', 'attachmentCount',
  ].includes(key))) return undefined;
  if (!hasExactKeys(value, Object.hasOwn(value, 'attachmentCount')
    ? ['id', 'senderId', 'content', 'createdAt', 'sequence', 'editedAt', 'deletedAt', 'attachmentCount']
    : ['id', 'senderId', 'content', 'createdAt', 'sequence', 'editedAt', 'deletedAt'])) return undefined;
  const { id, senderId, content, createdAt, sequence, editedAt, deletedAt } = value;
  const attachmentCount = Object.hasOwn(value, 'attachmentCount') ? value.attachmentCount : 0;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof senderId !== 'string' || !UUID_PATTERN.test(senderId) ||
    !validPreview(content) || !validDate(createdAt) ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
    typeof attachmentCount !== 'number' || !Number.isSafeInteger(attachmentCount) ||
    attachmentCount < 0 || attachmentCount > 5 ||
    !validNullableDate(editedAt) ||
    !validNullableDate(deletedAt) ||
    (deletedAt === null ? content === '' && attachmentCount === 0 : content !== '' || attachmentCount !== 0)
  ) return undefined;
  return { id, senderId, content, createdAt, sequence, editedAt, deletedAt, attachmentCount };
}

function readConversation(value: unknown): DirectMessageSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'peer', 'unreadCount', 'lastMessage'])) return null;
  const { id, unreadCount } = value;
  const peer = readPeer(value.peer);
  const lastMessage = readLastMessage(value.lastMessage);
  return typeof id === 'string' && UUID_PATTERN.test(id) && peer &&
    typeof unreadCount === 'number' && Number.isSafeInteger(unreadCount) && unreadCount >= 0 && unreadCount <= 2_147_483_647 &&
    lastMessage !== undefined
    ? { id, peer, unreadCount, lastMessage }
    : null;
}

export function readConversationList(value: unknown): DirectMessageSummary[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['conversations']) || !Array.isArray(value.conversations) || value.conversations.length > 500) return null;
  const conversations = value.conversations.map(readConversation);
  return conversations.every((entry): entry is DirectMessageSummary => entry !== null) ? conversations : null;
}

export function readConversationFromResponse(value: unknown): DirectMessageSummary | null {
  return isRecord(value) && hasExactKeys(value, ['conversation']) ? readConversation(value.conversation) : null;
}

export function readDirectMessage(value: unknown, conversationId: string): DirectMessage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'conversationId', 'sequence', 'sender', 'content', 'createdAt', 'editedAt', 'deletedAt', 'replyTo', 'attachments']) ||
    !isRecord(value.sender) || !hasExactKeys(value.sender, ['userId', 'username', 'displayName'])) return null;
  const { id, sequence, content, createdAt, editedAt, deletedAt } = value;
  const sender = value.sender;
  const attachments = readMessageAttachments(value.attachments);
  const replyTo = value.replyTo === null ? null : readDirectMessageReplyPreview(value.replyTo);
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) || value.conversationId !== conversationId ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
    typeof sender.userId !== 'string' || !UUID_PATTERN.test(sender.userId) ||
    typeof sender.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(sender.username) ||
    typeof sender.displayName !== 'string' || sender.displayName.length < 1 || sender.displayName.length > 50 ||
    typeof content !== 'string' || !attachments ||
    !validDate(createdAt) ||
    !validNullableDate(editedAt) ||
    !validNullableDate(deletedAt) ||
    (deletedAt === null
      ? (!isValidDirectMessageContent(content) && !(content === '' && attachments.length > 0))
      : (content !== '' || attachments.length > 0)) ||
    (value.replyTo !== null && replyTo === null)
  ) return null;
  return {
    id,
    conversationId,
    sequence,
    sender: { userId: sender.userId, username: sender.username, displayName: sender.displayName },
    content,
    createdAt,
    editedAt,
    deletedAt,
    replyTo,
    attachments,
  };
}

function readDirectMessageReplyPreview(value: unknown): DirectMessageReplyPreview | null {
  if (!isRecord(value) || Object.keys(value).some((key) =>
    !['id', 'sequence', 'senderDisplayName', 'excerpt', 'attachmentCount'].includes(key)) ||
    !hasExactKeys(value, Object.hasOwn(value, 'attachmentCount')
      ? ['id', 'sequence', 'senderDisplayName', 'excerpt', 'attachmentCount']
      : ['id', 'sequence', 'senderDisplayName', 'excerpt'])) return null;
  const { id, sequence, senderDisplayName, excerpt } = value;
  const attachmentCount = Object.hasOwn(value, 'attachmentCount') ? value.attachmentCount : 0;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
    typeof senderDisplayName !== 'string' || !senderDisplayName.trim() || Array.from(senderDisplayName).length > 50 ||
    typeof attachmentCount !== 'number' || !Number.isSafeInteger(attachmentCount) ||
    attachmentCount < 0 || attachmentCount > MAX_MESSAGE_ATTACHMENTS ||
    (excerpt !== null && (typeof excerpt !== 'string' || excerpt.includes('\0') || Array.from(excerpt).length > MAX_DIRECT_MESSAGE_REPLY_EXCERPT))
  ) return null;
  return { id: id.toLowerCase(), sequence, senderDisplayName, excerpt: excerpt as string | null, attachmentCount };
}

export function readMessagePage(value: unknown, conversationId: string, maxMessages = 50): DirectMessagePage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['messages', 'nextCursor', 'latestCursor', 'peerReadSequence']) ||
    !Array.isArray(value.messages) || value.messages.length > maxMessages) return null;
  const messages = value.messages.map((entry) => readDirectMessage(entry, conversationId));
  const { nextCursor, latestCursor, peerReadSequence } = value;
  if (
    !messages.every((entry): entry is DirectMessage => entry !== null) ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !CURSOR_PATTERN.test(nextCursor))) ||
    typeof latestCursor !== 'string' || !CURSOR_PATTERN.test(latestCursor) ||
    (peerReadSequence !== null && (typeof peerReadSequence !== 'number' ||
      !Number.isSafeInteger(peerReadSequence) || peerReadSequence < 0))
  ) return null;
  return { messages, nextCursor, latestCursor, peerReadSequence };
}

export function readCreatedMessage(value: unknown, conversationId: string): DirectMessage | null {
  return isRecord(value) && hasExactKeys(value, ['message']) ? readDirectMessage(value.message, conversationId) : null;
}

export function readDirectMessageChangesResponse(
  value: unknown,
  conversationId: string,
): { messages: DirectMessage[] } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['messages']) || !Array.isArray(value.messages) || value.messages.length > 50) return null;
  const messages = value.messages.map((entry) => readDirectMessage(entry, conversationId));
  if (!messages.every((entry): entry is DirectMessage => entry !== null)) return null;
  if (new Set(messages.map((entry) => entry.id)).size !== messages.length) return null;
  for (let index = 1; index < messages.length; index += 1) {
    if (messages[index - 1]!.sequence >= messages[index]!.sequence) return null;
  }
  return { messages };
}

export function isDirectMessageUserId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function isDirectMessageCursor(value: string): boolean {
  return CURSOR_PATTERN.test(value);
}
