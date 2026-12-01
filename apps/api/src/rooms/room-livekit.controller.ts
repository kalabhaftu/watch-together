import { Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomLiveKitService } from './room-livekit.service.js';

@Controller('rooms')
export class RoomLiveKitController {
  constructor(
    private readonly auth: AuthService,
    private readonly liveKit: RoomLiveKitService,
  ) {}

  @Post(':id/livekit-token')
  @HttpCode(HttpStatus.OK)
  async issueRoomToken(@Param('id') id: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.liveKit.issueRoomToken(roomId(id), user);
  }
}
