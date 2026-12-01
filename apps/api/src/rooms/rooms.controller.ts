import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomInvitationsService, type CreateInviteInput } from './room-invitations.service.js';
import { RoomsService, type CreateRoomInput } from './rooms.service.js';
import { MAX_ROOM_MESSAGE_LENGTH, RoomMessagesService, type RoomMessagePageInput } from './room-messages.service.js';

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as JsonObject;
}

function requiredString(body: JsonObject, field: string, maximumBytes: number): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0 || Buffer.byteLength(value, 'utf8') > maximumBytes) {
    throw new BadRequestException(`${field} is required and must not exceed ${maximumBytes} UTF-8 bytes.`);
  }
  return value;
}

function roomId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Room identifier is invalid.');
  }
  return value.toLowerCase();
}

function createRoomInput(value: unknown): CreateRoomInput {
  const body = asObject(value);
  const name = requiredString(body, 'name', 320).trim();
  if (!name || Array.from(name).length > 80 || /[\u0000-\u001f\u007f-\u009f]/u.test(name)) {
    throw new BadRequestException('Room name must be 1–80 characters.');
  }
  return { name };
}

function optionalInteger(
  body: JsonObject,
  field: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const value = body[field];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new BadRequestException(`${field} must be an integer from ${minimum} to ${maximum}.`);
  }
  return value;
}

function createInviteInput(value: unknown): CreateInviteInput {
  const body = asObject(value);
  return {
    expiresInMinutes: optionalInteger(body, 'expiresInMinutes', 24 * 60, 1, 7 * 24 * 60),
    maxUses: optionalInteger(body, 'maxUses', 5, 1, 50),
  };
}

function inviteToken(value: unknown): string {
  const body = asObject(value);
  const token = requiredString(body, 'token', 43);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new BadRequestException('Invite token is invalid.');
  }
  return token;
}

function messageContent(value: unknown): string {
  const body = asObject(value);
  const content = body.content;
  if (
    typeof content !== 'string' ||
    !content.trim() ||
    content.includes('\u0000') ||
    Array.from(content).length > MAX_ROOM_MESSAGE_LENGTH
  ) {
    throw new BadRequestException(`content must contain 1–${MAX_ROOM_MESSAGE_LENGTH} characters.`);
  }
  return content;
}

function messagePageInput(value: unknown): RoomMessagePageInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Message pagination parameters are invalid.');
  }
  const query = value as Record<string, unknown>;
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
    cursor: query.cursor as string | undefined,
    after: query.after as string | undefined,
    limit,
  };
}

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly auth: AuthService,
    private readonly rooms: RoomsService,
    private readonly messages: RoomMessagesService,
    private readonly invitations: RoomInvitationsService,
  ) {}

  @Get()
  async list(@Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { rooms: await this.rooms.listForUser(user.id) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.create(user.id, createRoomInput(body)) };
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  async join(@Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.invitations.joinWithInvite(user.id, inviteToken(body)) };
  }

  @Get(':id')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.getForUser(roomId(id), user.id) };
  }

  @Get(':id/messages')
  async listMessages(
    @Param('id') id: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.messages.listMessages(roomId(id), user.id, messagePageInput(query));
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  async postMessage(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { message: await this.messages.postMessage(roomId(id), user.id, messageContent(body)) };
  }

  @Post(':id/invites')
  @HttpCode(HttpStatus.CREATED)
  async createInvite(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.invitations.createInvite(roomId(id), user.id, createInviteInput(body));
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  async leave(@Param('id') id: string, @Req() request: SessionRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.rooms.leave(roomId(id), user.id);
  }
}
