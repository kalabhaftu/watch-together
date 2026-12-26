import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Put, Req } from '@nestjs/common';
import { readUpdateRoomChatPermissionsRequest } from '../../../../packages/contracts/room-chat-permissions.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomChatPermissionsService } from './room-chat-permissions.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomChatPermissionsController {
  constructor(private readonly auth: AuthService, private readonly permissions: RoomChatPermissionsService) {}

  @Get(':id/chat-permissions')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.permissions.get(roomId(id), user.id);
  }

  @Put(':id/chat-permissions')
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const input = readUpdateRoomChatPermissionsRequest(body);
    if (!input) throw new BadRequestException('Send exactly one boolean chatEnabled field.');
    return this.permissions.update(roomId(id), user.id, input.chatEnabled);
  }
}
