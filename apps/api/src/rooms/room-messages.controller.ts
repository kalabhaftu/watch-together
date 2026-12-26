import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import {
  isRoomMessageClientId,
  readRoomMessageCreateRequest,
  readRoomMessageEditRequest,
} from '../../../../packages/contracts/room-messages.js';
import { readRoomMessageSearchQuery } from '../../../../packages/contracts/room-message-search.js';
import { readRoomMessagePlaybackTimeIds } from '../../../../packages/contracts/room-message-playback-time.js';
import { RoomMessageMutationsService } from './room-message-mutations.service.js';
import { RoomMessageReadService } from './room-message-read.service.js';
import type { RoomMessagePageInput } from './room-message-types.js';
import { roomId } from './room-route-input.js';
import { RoomMessagesService } from './room-messages.service.js';

function messagePageInput(value: unknown): RoomMessagePageInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Message pagination parameters are invalid.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).some((key) => !['cursor', 'after', 'limit', 'ids'].includes(key))) {
    throw new BadRequestException('Message pagination parameters are invalid.');
  }
  if (query.ids !== undefined) {
    if (
      Object.keys(query).length !== 1 ||
      typeof query.ids !== 'string' || query.ids.length > 1_849
    ) {
      throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
    }
    const ids = query.ids.split(',');
    if (
      ids.length < 1 || ids.length > 50 ||
      !ids.every(isRoomMessageClientId) ||
      new Set(ids.map((id) => id.toLowerCase())).size !== ids.length
    ) {
      throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
    }
    return { ids: ids.map((id) => id.toLowerCase()), limit: ids.length };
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
    private readonly messageMutations: RoomMessageMutationsService,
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

  @Get(':id/messages/search')
  async searchMessages(
    @Param('id') id: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readRoomMessageSearchQuery(query);
    if (!input) throw new BadRequestException('Room message search parameters are invalid.');
    return this.messageReads.searchMessages(roomId(id), user.id, input);
  }

  @Get(':id/message-playback-times')
  @Header('Cache-Control', 'private, no-store')
  async messagePlaybackTimes(@Param('id') id: string, @Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    if (typeof query !== 'object' || query === null || Array.isArray(query) || Object.keys(query).length !== 1) {
      throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
    }
    const ids = readRoomMessagePlaybackTimeIds((query as Record<string, unknown>).ids);
    if (!ids) throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
    return this.messageReads.messagePlaybackTimes(roomId(id), user.id, ids);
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
      message: await this.messages.postMessage(
        roomId(id),
        user.id,
        input.content,
        input.clientMessageId,
        input.replyToMessageId,
        input.attachmentIds,
        input.includePlaybackTime === true,
      ),
    };
  }

  @Patch(':id/messages/:messageId')
  async editMessage(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readRoomMessageEditRequest(body);
    if (!input) throw new BadRequestException('Room message edit request is invalid.');
    if (input.expectedAccountId !== undefined && input.expectedAccountId !== user.id) {
      throw new ConflictException({
        code: 'ROOM_MESSAGE_ACCOUNT_CHANGED',
        message: 'The signed-in account changed. Review the message before editing.',
      });
    }
    return {
      message: await this.messageMutations.editMessage(roomId(id), user.id, roomId(messageId), input.content),
    };
  }

  @Delete(':id/messages/:messageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMessage(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Req() request: SessionRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.messageMutations.deleteMessage(roomId(id), user.id, roomId(messageId));
  }
}
