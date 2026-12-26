import {
  MAX_MESSAGE_ATTACHMENTS,
  readMessageAttachmentIds,
  readMessageAttachments,
  type MessageAttachment,
} from './message-attachments';

export const MAX_ROOM_MESSAGE_LENGTH = 2_000;
export const MAX_ROOM_MESSAGE_REPLY_EXCERPT = 160;

export type RoomMessageCreateRequest = {
  content: string;
  clientMessageId?: string;
  expectedAccountId?: string;
  replyToMessageId?: string;
  attachmentIds?: string[];
  includePlaybackTime?: true;
};

export type RoomMessageEditRequest = {
  content: string;
  expectedAccountId?: string;
};

export type RoomMessage = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  replyTo: RoomMessageReplyPreview | null;
  attachments: MessageAttachment[];
};

export type RoomMessageReplyPreview = {
  id: string;
  sequence: number;
  senderDisplayName: string;
  excerpt: string | null;
  attachmentCount: number;
};

export type RoomMessageResponse = { message: RoomMessage };
export type RoomMessagePageResponse = {
  messages: RoomMessage[];
  nextCursor: string | null;
  latestCursor: string;
};
export type RoomMessageMutationEvent = { changed: true };

export type RoomTypingRequest = { isTyping: boolean };

export type RoomTypingEvent = {
  userId: string;
  username: string;
  displayName: string;
  isTyping: boolean;
};

export type RoomMessagesChangedEvent = { latestMessageSequence: number };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isMessageContent(content: unknown): content is string {
  const characterCount = typeof content === 'string' ? Array.from(content).length : 0;
  return typeof content === 'string' && content.trim().length > 0 && !content.includes('\u0000') &&
    characterCount <= MAX_ROOM_MESSAGE_LENGTH &&
    new TextEncoder().encode(content).byteLength <= MAX_ROOM_MESSAGE_LENGTH * 4;
}

function readExpectedAccountId(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  return isRoomMessageClientId(value) ? value.toLowerCase() : null;
}

function isDateTime(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

export function readRoomTypingRequest(value: unknown): RoomTypingRequest | null {
  return isRecord(value) && hasExactKeys(value, ['isTyping']) && typeof value.isTyping === 'boolean'
    ? { isTyping: value.isTyping }
    : null;
}

export function readRoomTypingEvent(value: unknown): RoomTypingEvent | null {
  if (!isRecord(value) || !hasExactKeys(value, ['userId', 'username', 'displayName', 'isTyping'])) return null;
  const { userId, username, displayName, isTyping } = value;
  return typeof userId === 'string' && UUID_PATTERN.test(userId) &&
    typeof username === 'string' && USERNAME_PATTERN.test(username) &&
    typeof displayName === 'string' && displayName.trim().length > 0 && Array.from(displayName).length <= 50 &&
    typeof isTyping === 'boolean'
    ? { userId, username, displayName, isTyping }
    : null;
}

export function readRoomMessagesChangedEvent(value: unknown): RoomMessagesChangedEvent | null {
  return isRecord(value) && hasExactKeys(value, ['latestMessageSequence']) &&
    typeof value.latestMessageSequence === 'number' &&
    Number.isSafeInteger(value.latestMessageSequence) && value.latestMessageSequence > 0
    ? { latestMessageSequence: value.latestMessageSequence }
    : null;
}

export function readRoomMessageMutationEvent(value: unknown): RoomMessageMutationEvent | null {
  return isRecord(value) && hasExactKeys(value, ['changed']) && value.changed === true
    ? { changed: true }
    : null;
}

export function readRoomMessage(value: unknown, expectedRoomId?: string): RoomMessage | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'roomId', 'sequence', 'sender', 'content', 'createdAt', 'editedAt', 'deletedAt', 'replyTo', 'attachments',
  ]) || !isRecord(value.sender) || !hasExactKeys(value.sender, ['userId', 'username', 'displayName'])) return null;
  const sender = value.sender;
  const attachments = readMessageAttachments(value.attachments);
  if (
    !isRoomMessageClientId(value.id) || !isRoomMessageClientId(value.roomId) ||
    (expectedRoomId !== undefined && value.roomId.toLowerCase() !== expectedRoomId.toLowerCase()) ||
    typeof value.sequence !== 'number' || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
    !isRoomMessageClientId(sender.userId) ||
    typeof sender.username !== 'string' || !USERNAME_PATTERN.test(sender.username) ||
    typeof sender.displayName !== 'string' || sender.displayName.trim().length < 1 ||
    Array.from(sender.displayName).length > 50 ||
    typeof value.content !== 'string' || !attachments ||
    (value.deletedAt === null
      ? (!isMessageContent(value.content) && !(value.content === '' && attachments.length > 0))
      : (value.content !== '' || attachments.length > 0)) ||
    !isDateTime(value.createdAt) ||
    (value.editedAt !== null && !isDateTime(value.editedAt)) ||
    (value.deletedAt !== null && !isDateTime(value.deletedAt))
  ) return null;
  const replyTo = value.replyTo === null ? null : readRoomMessageReplyPreview(value.replyTo);
  if (value.replyTo !== null && replyTo === null) return null;
  return {
    id: value.id.toLowerCase(),
    roomId: value.roomId.toLowerCase(),
    sequence: value.sequence,
    sender: {
      userId: sender.userId.toLowerCase(),
      username: sender.username,
      displayName: sender.displayName,
    },
    content: value.content,
    createdAt: value.createdAt,
    editedAt: value.editedAt as string | null,
    deletedAt: value.deletedAt as string | null,
    replyTo,
    attachments,
  };
}

function readRoomMessageReplyPreview(value: unknown): RoomMessageReplyPreview | null {
  if (!isRecord(value) || Object.keys(value).some((key) =>
    !['id', 'sequence', 'senderDisplayName', 'excerpt', 'attachmentCount'].includes(key)) ||
    !hasExactKeys(value, Object.hasOwn(value, 'attachmentCount')
      ? ['id', 'sequence', 'senderDisplayName', 'excerpt', 'attachmentCount']
      : ['id', 'sequence', 'senderDisplayName', 'excerpt'])) return null;
  const { id, sequence, senderDisplayName, excerpt } = value;
  const attachmentCount = Object.hasOwn(value, 'attachmentCount') ? value.attachmentCount : 0;
  if (
    !isRoomMessageClientId(id) ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
    typeof senderDisplayName !== 'string' || !senderDisplayName.trim() || Array.from(senderDisplayName).length > 50 ||
    typeof attachmentCount !== 'number' || !Number.isSafeInteger(attachmentCount) ||
    attachmentCount < 0 || attachmentCount > MAX_MESSAGE_ATTACHMENTS ||
    (excerpt !== null && (typeof excerpt !== 'string' || Array.from(excerpt).length > MAX_ROOM_MESSAGE_REPLY_EXCERPT || excerpt.includes('\u0000')))
  ) return null;
  return { id: id.toLowerCase(), sequence, senderDisplayName, excerpt: excerpt as string | null, attachmentCount };
}

export function readRoomMessageResponse(value: unknown, expectedRoomId: string): RoomMessageResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['message'])) return null;
  const message = readRoomMessage(value.message, expectedRoomId);
  return message ? { message } : null;
}

export function readRoomMessagePageResponse(
  value: unknown,
  expectedRoomId: string,
): RoomMessagePageResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['messages', 'nextCursor', 'latestCursor']) ||
    !Array.isArray(value.messages) || value.messages.length > 50) return null;
  const messages = value.messages.map((entry) => readRoomMessage(entry, expectedRoomId));
  const nextCursor = value.nextCursor;
  const latestCursor = value.latestCursor;
  if (
    !messages.every((message): message is RoomMessage => message !== null) ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(nextCursor))) ||
    typeof latestCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(latestCursor)
  ) return null;
  return { messages, nextCursor, latestCursor };
}

export function isRoomMessageClientId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function readRoomMessageCreateRequest(value: unknown): RoomMessageCreateRequest | null {
  if (!isRecord(value) || !Object.hasOwn(value, 'content')) return null;
  if (Object.keys(value).some((key) => !['content', 'clientMessageId', 'expectedAccountId', 'replyToMessageId', 'attachmentIds', 'includePlaybackTime'].includes(key))) return null;

  const content = value.content;
  const attachmentIds = value.attachmentIds === undefined ? undefined : readMessageAttachmentIds(value.attachmentIds);
  if (attachmentIds === null || (!isMessageContent(content) && !(content === '' && (attachmentIds?.length ?? 0) > 0))) return null;

  const clientMessageId = value.clientMessageId;
  const expectedAccountId = readExpectedAccountId(value.expectedAccountId);
  const replyToMessageId = value.replyToMessageId;
  if (clientMessageId !== undefined && !isRoomMessageClientId(clientMessageId)) return null;
  if (expectedAccountId === null) return null;
  if (replyToMessageId !== undefined && !isRoomMessageClientId(replyToMessageId)) return null;
  if (value.includePlaybackTime !== undefined && value.includePlaybackTime !== true) return null;
  return {
    content,
    ...(typeof clientMessageId === 'string' ? { clientMessageId: clientMessageId.toLowerCase() } : {}),
    ...(expectedAccountId !== undefined ? { expectedAccountId } : {}),
    ...(typeof replyToMessageId === 'string' ? { replyToMessageId: replyToMessageId.toLowerCase() } : {}),
    ...(attachmentIds !== undefined ? { attachmentIds } : {}),
    ...(value.includePlaybackTime === true ? { includePlaybackTime: true as const } : {}),
  };
}

export function readRoomMessageEditRequest(value: unknown): RoomMessageEditRequest | null {
  if (!isRecord(value) || !Object.hasOwn(value, 'content')) return null;
  if (Object.keys(value).some((key) => key !== 'content' && key !== 'expectedAccountId')) return null;
  if (!isMessageContent(value.content)) return null;

  const expectedAccountId = readExpectedAccountId(value.expectedAccountId);
  if (expectedAccountId === null) return null;
  return {
    content: value.content,
    ...(expectedAccountId !== undefined ? { expectedAccountId } : {}),
  };
}
