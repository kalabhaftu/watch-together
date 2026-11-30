export type MessagePeer = { id: string; username: string; displayName: string };

export type DirectMessageSummary = {
  id: string;
  peer: MessagePeer;
  lastMessage: null | {
    id: string;
    senderId: string;
    content: string;
    createdAt: string;
    sequence: number;
  };
};

export type DirectMessage = {
  id: string;
  conversationId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

export type DirectMessagePage = {
  messages: DirectMessage[];
  nextCursor: string | null;
  latestCursor: string;
};

export class DirectMessagesError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DirectMessagesError';
    this.status = status;
  }
}

export async function directMessagesRequest(
  path: string,
  method: 'GET' | 'POST',
  body?: Record<string, string>,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new DirectMessagesError('Messages could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : 'The request could not be completed.';
    throw new DirectMessagesError(message, response.status);
  }
  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURSOR_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function validDate(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function validContent(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0') &&
    Array.from(value).length >= 1 && Array.from(value).length <= 2_000 &&
    new TextEncoder().encode(value).byteLength <= 8_000;
}

function validPreview(value: unknown): value is string {
  return typeof value === 'string' && !value.includes('\0') && Array.from(value).length <= 240 &&
    new TextEncoder().encode(value).byteLength <= 960;
}

function readPeer(value: unknown): MessagePeer | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return null;
  const { id, username, displayName } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length >= 1 && displayName.length <= 50
    ? { id, username, displayName }
    : null;
}

function readLastMessage(value: unknown): DirectMessageSummary['lastMessage'] | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'senderId', 'content', 'createdAt', 'sequence'])) return undefined;
  const { id, senderId, content, createdAt, sequence } = value;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof senderId !== 'string' || !UUID_PATTERN.test(senderId) ||
    !validPreview(content) || !validDate(createdAt) ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1
  ) return undefined;
  return { id, senderId, content, createdAt, sequence };
}

function readConversation(value: unknown): DirectMessageSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'peer', 'lastMessage'])) return null;
  const { id } = value;
  const peer = readPeer(value.peer);
  const lastMessage = readLastMessage(value.lastMessage);
  return typeof id === 'string' && UUID_PATTERN.test(id) && peer && lastMessage !== undefined
    ? { id, peer, lastMessage }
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

function readMessage(value: unknown, conversationId: string): DirectMessage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'conversationId', 'sequence', 'sender', 'content', 'createdAt']) ||
    !isRecord(value.sender) || !hasExactKeys(value.sender, ['userId', 'username', 'displayName'])) return null;
  const { id, sequence, content, createdAt } = value;
  const sender = value.sender;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) || value.conversationId !== conversationId ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
    typeof sender.userId !== 'string' || !UUID_PATTERN.test(sender.userId) ||
    typeof sender.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(sender.username) ||
    typeof sender.displayName !== 'string' || sender.displayName.length < 1 || sender.displayName.length > 50 ||
    !validContent(content) || !validDate(createdAt)
  ) return null;
  return {
    id,
    conversationId,
    sequence,
    sender: { userId: sender.userId, username: sender.username, displayName: sender.displayName },
    content,
    createdAt,
  };
}

export function readMessagePage(value: unknown, conversationId: string): DirectMessagePage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['messages', 'nextCursor', 'latestCursor']) || !Array.isArray(value.messages) || value.messages.length > 50) return null;
  const messages = value.messages.map((entry) => readMessage(entry, conversationId));
  const { nextCursor, latestCursor } = value;
  if (
    !messages.every((entry): entry is DirectMessage => entry !== null) ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !CURSOR_PATTERN.test(nextCursor))) ||
    typeof latestCursor !== 'string' || !CURSOR_PATTERN.test(latestCursor)
  ) return null;
  return { messages, nextCursor, latestCursor };
}

export function readCreatedMessage(value: unknown, conversationId: string): DirectMessage | null {
  return isRecord(value) && hasExactKeys(value, ['message']) ? readMessage(value.message, conversationId) : null;
}

export function isDirectMessageUserId(value: string): boolean {
  return UUID_PATTERN.test(value);
}
