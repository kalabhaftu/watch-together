import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';

export type ChatMessage = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

export type ChatPage = { messages: ChatMessage[]; nextCursor: string | null; latestCursor: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readMessage(value: unknown, roomId: string): ChatMessage | null {
  if (!isRecord(value) || !isRecord(value.sender)) return null;
  const sender = value.sender;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    value.roomId !== roomId ||
    typeof value.sequence !== 'number' || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
    typeof sender.userId !== 'string' || !UUID_PATTERN.test(sender.userId) ||
    typeof sender.username !== 'string' || sender.username.length < 1 || sender.username.length > 24 ||
    typeof sender.displayName !== 'string' || sender.displayName.length < 1 || sender.displayName.length > 50 ||
    typeof value.content !== 'string' || Array.from(value.content).length < 1 ||
    Array.from(value.content).length > MAX_ROOM_MESSAGE_LENGTH ||
    new TextEncoder().encode(value.content).byteLength > MAX_ROOM_MESSAGE_LENGTH * 4 ||
    typeof value.createdAt !== 'string' || value.createdAt.length > 40 || !Number.isFinite(Date.parse(value.createdAt))
  ) {
    return null;
  }
  return {
    id: value.id,
    roomId,
    sequence: value.sequence,
    sender: { userId: sender.userId, username: sender.username, displayName: sender.displayName },
    content: value.content,
    createdAt: value.createdAt,
  };
}

export function readPage(value: unknown, roomId: string): ChatPage | null {
  if (!isRecord(value) || !Array.isArray(value.messages) || value.messages.length > 50) return null;
  const messages = value.messages.map((entry) => readMessage(entry, roomId));
  const nextCursor = value.nextCursor;
  const latestCursor = value.latestCursor;
  if (
    !messages.every((message): message is ChatMessage => message !== null) ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(nextCursor))) ||
    typeof latestCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(latestCursor)
  ) {
    return null;
  }
  return { messages, nextCursor, latestCursor };
}

export function readCreatedMessage(value: unknown, roomId: string): ChatMessage | null {
  if (!isRecord(value)) return null;
  return readMessage(value.message, roomId);
}
