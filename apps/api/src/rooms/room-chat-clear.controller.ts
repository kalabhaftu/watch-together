import { BadRequestException, Body, Controller, Param, Post, Req } from '@nestjs/common';
import { readRoomChatClearRequest } from '../../../../packages/contracts/room-chat-clear.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomChatClearService } from './room-chat-clear.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomChatClearController {
  constructor(private readonly auth: AuthService, private readonly clearChat: RoomChatClearService) {}

  @Post(':id/chat-clear')
  async clear(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const input = readRoomChatClearRequest(body);
    if (!input) throw new BadRequestException('Invalid chat clear request.');
    return this.clearChat.clear(roomId(id), user.id, input.username);
  }
}
