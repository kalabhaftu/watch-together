import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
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
import { readRoomMessageCreateRequest } from '../../../../packages/contracts/room-messages.js';
import { RoomMessageReadService } from './room-message-read.service.js';
import type { RoomMessagePageInput } from './room-message-types.js';
import { roomId } from './room-route-input.js';
import { RoomMessagesService } from './room-messages.service.js';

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
    private readonly messageReads: RoomMessageReadService,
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
    return this.messageReads.listMessages(roomId(id), user.id, messagePageInput(query));
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  async postMessage(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readRoomMessageCreateRequest(body);
    if (!input) throw new BadRequestException('Room message request is invalid.');
    if (input.expectedAccountId !== undefined && input.expectedAccountId !== user.id) {
      throw new ConflictException({
        code: 'ROOM_MESSAGE_ACCOUNT_CHANGED',
        message: 'The signed-in account changed. Review the pending message before retrying.',
      });
    }
    return {
      message: await this.messages.postMessage(roomId(id), user.id, input.content, input.clientMessageId),
    };
  }
}
