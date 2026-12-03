import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  MAX_DIRECT_MESSAGE_LENGTH,
  readDirectMessageCreateRequest,
  readDirectMessageEditRequest,
  type DirectMessageCreateRequest,
  type DirectMessageEditRequest,
} from '../../../../packages/contracts/direct-messages.js';

export { MAX_DIRECT_MESSAGE_LENGTH };

export type DirectMessagePageInput = { limit: number; cursor?: string; after?: string };

type ConversationCursor = { conversationId: string; sequence: number };

function directMessageSearchQueryHash(query: string): string {
  return createHash('sha256').update(query, 'utf8').digest('hex');
}

export function readDirectMessageCreateInput(value: unknown): DirectMessageCreateRequest {
  const input = readDirectMessageCreateRequest(value);
  if (!input) {
    throw new BadRequestException(
      `Provide content, an optional clientMessageId, and an optional expectedAccountId. Content must contain 1–${MAX_DIRECT_MESSAGE_LENGTH} characters.`,
    );
  }
  return input;
}

export function readDirectMessageIdentifier(value: string, field: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException(`${field} is invalid.`);
  }
  return value.toLowerCase();
}

export function readDirectMessageConversationInput(value: unknown): string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== 1 || typeof body.userId !== 'string') {
    throw new BadRequestException('Provide only userId.');
  }
  return readDirectMessageIdentifier(body.userId, 'userId');
}

export function readDirectMessagePageInput(value: unknown): DirectMessagePageInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Message pagination parameters are invalid.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).some((field) => !['limit', 'cursor', 'after'].includes(field))) {
    throw new BadRequestException('Message pagination parameters are invalid.');
  }
  if (query.cursor !== undefined && query.after !== undefined) {
    throw new BadRequestException('Use either cursor or after, not both.');
  }
  for (const field of ['cursor', 'after'] as const) {
    const cursor = query[field];
    if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 128)) {
      throw new BadRequestException('Message cursor is invalid.');
    }
  }

  let limit = 50;
  if (query.limit !== undefined) {
    if (typeof query.limit !== 'string' || !/^[1-9][0-9]*$/.test(query.limit)) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    limit = Number(query.limit);
    if (limit > 50) throw new BadRequestException('limit must be an integer from 1 to 50.');
  }
  return {
    limit,
    cursor: query.cursor as string | undefined,
    after: query.after as string | undefined,
  };
}

export function readDirectMessageEditInput(value: unknown): DirectMessageEditRequest {
  const input = readDirectMessageEditRequest(value);
  if (!input) {
    throw new BadRequestException(
      `Provide content and an optional expectedAccountId. Content must contain 1–${MAX_DIRECT_MESSAGE_LENGTH} characters.`,
    );
  }
  return input;
}

export function readDirectMessageChangesInput(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).length !== 1 || typeof query.ids !== 'string' || query.ids.length > 1_849) {
    throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
  }
  const values = query.ids.split(',');
  if (values.length < 1 || values.length > 50) {
    throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
  }
  const ids = values.map((id) => readDirectMessageIdentifier(id, 'Message identifier'));
  if (new Set(ids).size !== ids.length) {
    throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
  }
  return ids;
}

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

export function encodeDirectMessageSearchCursor(conversationId: string, query: string, sequence: number): string {
  return Buffer.from(
    JSON.stringify({ conversationId, queryHash: directMessageSearchQueryHash(query), sequence }),
    'utf8',
  ).toString('base64url');
}

export function decodeDirectMessageSearchCursor(value: string, conversationId: string, query: string): number {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) {
    throw new BadRequestException('Message search cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid cursor');
    const cursor = parsed as { conversationId?: unknown; queryHash?: unknown; sequence?: unknown };
    if (
      Object.keys(cursor).length !== 3 ||
      typeof cursor.conversationId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.conversationId) ||
      cursor.conversationId.toLowerCase() !== conversationId.toLowerCase() ||
      cursor.queryHash !== directMessageSearchQueryHash(query) ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 1
    ) throw new Error('invalid search cursor');
    return cursor.sequence;
  } catch {
    throw new BadRequestException('Message search cursor is invalid.');
  }
}

export function validateDirectMessageContent(content: string): void {
  const input = readDirectMessageCreateRequest({ content });
  if (!input) {
    throw new BadRequestException(`content must contain 1–${MAX_DIRECT_MESSAGE_LENGTH} characters.`);
  }
}
