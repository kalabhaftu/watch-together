import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { readDirectMessageTypingRequest } from '../../../../packages/contracts/direct-messages.js';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';
import { readDirectMessageIdentifier } from './direct-message-validation.js';
import { DirectMessageTypingService } from './direct-message-typing.service.js';

@Controller('direct-messages')
export class DirectMessageTypingController {
  constructor(
    private readonly auth: AuthService,
    private readonly typing: DirectMessageTypingService,
  ) {}

  @Post('conversations/:id/typing')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setTyping(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: DirectMessageRequest,
  ): Promise<void> {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readDirectMessageTypingRequest(body);
    if (!input) throw new BadRequestException('Direct-message typing state is invalid.');
    await this.typing.setTyping(readDirectMessageIdentifier(id, 'Conversation identifier'), user.id, input.isTyping);
  }

}
