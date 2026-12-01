export const MAX_ROOM_MESSAGE_LENGTH = 2_000;

export type RoomMessageCreateRequest = {
  content: string;
  clientMessageId?: string;
  expectedAccountId?: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isRoomMessageClientId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function readRoomMessageCreateRequest(value: unknown): RoomMessageCreateRequest | null {
  if (!isRecord(value) || !Object.hasOwn(value, 'content')) return null;
  if (Object.keys(value).some((key) => key !== 'content' && key !== 'clientMessageId' && key !== 'expectedAccountId')) return null;

  const content = value.content;
  const characterCount = typeof content === 'string' ? Array.from(content).length : 0;
  if (
    typeof content !== 'string' || !content.trim() || content.includes('\u0000') ||
    characterCount < 1 || characterCount > MAX_ROOM_MESSAGE_LENGTH ||
    new TextEncoder().encode(content).byteLength > MAX_ROOM_MESSAGE_LENGTH * 4
  ) return null;

  const clientMessageId = value.clientMessageId;
  const expectedAccountId = value.expectedAccountId;
  if (clientMessageId !== undefined && !isRoomMessageClientId(clientMessageId)) return null;
  if (expectedAccountId !== undefined && !isRoomMessageClientId(expectedAccountId)) return null;
  return {
    content,
    ...(typeof clientMessageId === 'string' ? { clientMessageId: clientMessageId.toLowerCase() } : {}),
    ...(typeof expectedAccountId === 'string' ? { expectedAccountId: expectedAccountId.toLowerCase() } : {}),
  };
}
