import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { readRoomTypingRequest } from '../../../../packages/contracts/room-messages.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomTypingService } from './room-typing.service.js';

@Controller('rooms')
export class RoomTypingController {
  constructor(
    private readonly auth: AuthService,
    private readonly typing: RoomTypingService,
  ) {}

  @Post(':id/chat/typing')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setTyping(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readRoomTypingRequest(body);
    if (!input) throw new BadRequestException('Room typing state is invalid.');
    await this.typing.setTyping(roomId(id), user.id, input.isTyping);
  }
}
