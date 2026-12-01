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
import { asRoomObject, roomId } from './room-route-input.js';
import { MAX_ROOM_MESSAGE_LENGTH, RoomMessagesService, type RoomMessagePageInput } from './room-messages.service.js';

function messageContent(value: unknown): string {
  const body = asRoomObject(value);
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
export class RoomMessagesController {
  constructor(
    private readonly auth: AuthService,
    private readonly messages: RoomMessagesService,
  ) {}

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
}
