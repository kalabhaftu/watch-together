import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomMessagePinsService } from './room-message-pins.service.js';

@Controller('rooms')
export class RoomMessagePinsController {
  constructor(
    private readonly auth: AuthService,
    private readonly pins: RoomMessagePinsService,
  ) {}

  @Get(':id/message-pins')
  async listPins(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.pins.listPins(roomId(id), user.id);
  }

  @Post(':id/message-pins/:messageId')
  @HttpCode(HttpStatus.OK)
  async pinMessage(
    @Param('id') id: string,
    @Param('messageId') rawMessageId: string,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.pins.pinMessage(roomId(id), user.id, roomId(rawMessageId));
  }

  @Delete(':id/message-pins/:messageId')
  @HttpCode(HttpStatus.OK)
  async unpinMessage(
    @Param('id') id: string,
    @Param('messageId') rawMessageId: string,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.pins.unpinMessage(roomId(id), user.id, roomId(rawMessageId));
  }
}
