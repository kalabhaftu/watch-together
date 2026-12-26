import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomActivityPageInput } from './room-activity-input.js';
import { RoomPlaybackActivityService } from './room-playback-activity.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomPlaybackActivityController {
  constructor(private readonly auth: AuthService, private readonly activity: RoomPlaybackActivityService) {}

  @Get(':id/playback-activity')
  @Header('Cache-Control', 'private, no-store')
  async list(@Param('id') id: string, @Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.activity.list(roomId(id), user.id, roomActivityPageInput(query));
  }
}
