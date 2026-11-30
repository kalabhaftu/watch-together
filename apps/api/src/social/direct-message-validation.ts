import { BadRequestException } from '@nestjs/common';

export const MAX_DIRECT_MESSAGE_LENGTH = 2_000;

export type DirectMessagePageInput = { limit: number; cursor?: string; after?: string };

type ConversationCursor = { conversationId: string; sequence: number };

export function encodeDirectMessageCursor(conversationId: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ conversationId, sequence }), 'utf8').toString('base64url');
}

export function decodeDirectMessageCursor(
  value: string,
  conversationId: string,
  allowStart: boolean,
): ConversationCursor {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new BadRequestException('Message cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('invalid cursor');
    }
    const cursor = parsed as { conversationId?: unknown; sequence?: unknown };
    if (
      Object.keys(cursor).length !== 2 ||
      typeof cursor.conversationId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.conversationId) ||
      cursor.conversationId.toLowerCase() !== conversationId ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 0 ||
      (!allowStart && cursor.sequence === 0)
    ) {
      throw new Error('invalid cursor fields');
    }
    return { conversationId: cursor.conversationId.toLowerCase(), sequence: cursor.sequence };
  } catch {
    throw new BadRequestException('Message cursor is invalid.');
  }
}

export function validateDirectMessageContent(content: string): void {
  const count = Array.from(content).length;
  if (!content.trim() || content.includes('\u0000') || count > MAX_DIRECT_MESSAGE_LENGTH) {
    throw new BadRequestException(`content must contain 1–${MAX_DIRECT_MESSAGE_LENGTH} characters.`);
  }
}
