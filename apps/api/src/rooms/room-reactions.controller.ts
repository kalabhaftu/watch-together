import { BadRequestException, Body, Controller, Get, Param, Patch, Query, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { asRoomObject, roomId } from './room-route-input.js';
import { isRoomReactionEmoji, roomReactionMessageId, roomReactionMessageIds, type RoomReactionEmoji } from './room-reaction-validation.js';
import { RoomReactionsService } from './room-reactions.service.js';

function reactionMutation(value: unknown): { emoji: RoomReactionEmoji; active: boolean } {
  const body = asRoomObject(value);
  if (
    Object.keys(body).length !== 2 ||
    !Object.hasOwn(body, 'emoji') ||
    !Object.hasOwn(body, 'active') ||
    !isRoomReactionEmoji(body.emoji) ||
    typeof body.active !== 'boolean'
  ) {
    throw new BadRequestException('Choose an allowed emoji and whether it is active.');
  }
  return { emoji: body.emoji, active: body.active };
}

@Controller('rooms')
export class RoomReactionsController {
  constructor(
    private readonly auth: AuthService,
    private readonly reactions: RoomReactionsService,
  ) {}

  @Get(':id/message-reactions')
  async listMessageReactions(
    @Param('id') id: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    return this.list(id, query, request, false);
  }

  @Get(':id/message-reactions-v2')
  async listExtendedMessageReactions(
    @Param('id') id: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    return this.list(id, query, request, true);
  }

  private async list(id: string, query: unknown, request: SessionRequest, extended: boolean) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return {
      reactions: await this.reactions.listMessageReactions(roomId(id), user.id, roomReactionMessageIds(query), extended),
    };
  }

  @Patch(':id/messages/:messageId/reaction')
  async setMessageReaction(
    @Param('id') id: string,
    @Param('messageId') rawMessageId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const mutation = reactionMutation(body);
    return this.reactions.setMessageReaction(
      roomId(id),
      roomReactionMessageId(rawMessageId),
      user.id,
      mutation.emoji,
      mutation.active,
    );
  }
}
