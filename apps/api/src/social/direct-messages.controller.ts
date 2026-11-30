import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { DirectMessagesService, type DirectMessagePageInput } from './direct-messages.service.js';

type DirectMessageRequest = {
  headers: {
    cookie?: string | string[];
    origin?: string | string[];
    'sec-fetch-site'?: string | string[];
  };
};

type JsonObject = Record<string, unknown>;

function sessionFromCookieHeader(cookieHeader: string | string[] | undefined, name: string): string | null {
  const header = typeof cookieHeader === 'string' ? cookieHeader : undefined;
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || null;
  }
  return null;
}

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as JsonObject;
}

function exactStringField(value: unknown, field: string): string {
  const body = asObject(value);
  if (
    Object.keys(body).length !== 1 ||
    !Object.hasOwn(body, field) ||
    typeof body[field] !== 'string'
  ) {
    throw new BadRequestException(`Provide only ${field}.`);
  }
  return body[field] as string;
}

function uuid(value: string, field: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException(`${field} is invalid.`);
  }
  return value.toLowerCase();
}

function messageContent(value: unknown): string {
  const content = exactStringField(value, 'content');
  if (!content.trim() || content.includes('\u0000') || Array.from(content).length > 2_000) {
    throw new BadRequestException('content must contain 1–2000 characters.');
  }
  return content;
}

function messagePageInput(value: unknown): DirectMessagePageInput {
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

function assertAllowedBrowserOrigin(request: DirectMessageRequest): void {
  const originHeader = request.headers.origin;
  const fetchSiteHeader = request.headers['sec-fetch-site'];
  if (Array.isArray(originHeader) || Array.isArray(fetchSiteHeader)) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  const origin = originHeader;
  const fetchSite = fetchSiteHeader;
  if (origin === undefined) {
    if (fetchSite === 'cross-site') throw new ForbiddenException('Cross-site requests are not allowed.');
    return;
  }

  const allowedOrigins = new Set<string>();
  const configured = process.env.WEB_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  if (configured) {
    try {
      const parsed = new URL(configured);
      const secureInProduction = process.env.NODE_ENV !== 'production' || parsed.protocol === 'https:';
      if (['http:', 'https:'].includes(parsed.protocol) && secureInProduction && !parsed.username && !parsed.password) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Invalid configuration fails closed for browser requests.
    }
  }
  if (process.env.NODE_ENV === 'development') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  if (
    !allowedOrigins.has(parsedOrigin.origin) ||
    origin !== parsedOrigin.origin ||
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    fetchSite === 'cross-site'
  ) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
}

@Controller('direct-messages')
export class DirectMessagesController {
  constructor(
    private readonly auth: AuthService,
    private readonly directMessages: DirectMessagesService,
  ) {}

  @Get('conversations')
  async listConversations(@Req() request: DirectMessageRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.directMessages.listConversations(user.id);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.CREATED)
  async createConversation(@Body() value: unknown, @Req() request: DirectMessageRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const peerId = uuid(exactStringField(value, 'userId'), 'userId');
    return this.directMessages.createConversation(user.id, peerId);
  }

  @Get('conversations/:id/messages')
  async listMessages(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @Req() request: DirectMessageRequest,
  ) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.directMessages.listMessages(uuid(id, 'Conversation identifier'), user.id, messagePageInput(query));
  }

  @Post('conversations/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  async postMessage(
    @Param('id') id: string,
    @Body() value: unknown,
    @Req() request: DirectMessageRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.directMessages.postMessage(uuid(id, 'Conversation identifier'), user.id, messageContent(value));
  }
}
