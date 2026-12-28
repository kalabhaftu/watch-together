import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { DirectMessagePinsService } from './direct-message-pins.service.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';
import { readDirectMessageIdentifier } from './direct-message-validation.js';

@Controller('direct-messages')
export class DirectMessagePinsController {
  constructor(private readonly auth: AuthService, private readonly pins: DirectMessagePinsService) {}

  @Get('conversations/:conversationId/pins')
  async listPins(@Param('conversationId') conversationId: string, @Req() request: DirectMessageRequest) {
    const user = await this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.pins.list(readDirectMessageIdentifier(conversationId, 'Conversation identifier'), user.id);
  }

  @Post('conversations/:conversationId/pins/:messageId')
  @HttpCode(HttpStatus.OK)
  async pinMessage(
    @Param('conversationId') conversationId: string, @Param('messageId') messageId: string,
    @Req() request: DirectMessageRequest,
  ) {
    return this.set(conversationId, messageId, request, true);
  }

  @Delete('conversations/:conversationId/pins/:messageId')
  async unpinMessage(
    @Param('conversationId') conversationId: string, @Param('messageId') messageId: string,
    @Req() request: DirectMessageRequest,
  ) {
    return this.set(conversationId, messageId, request, false);
  }

  private async set(conversationId: string, messageId: string, request: DirectMessageRequest, pinned: boolean) {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.pins.set(
      readDirectMessageIdentifier(conversationId, 'Conversation identifier'),
      readDirectMessageIdentifier(messageId, 'Message identifier'), user.id, pinned,
    );
  }
}
