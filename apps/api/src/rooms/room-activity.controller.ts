import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { roomActivityPageInput } from './room-activity-input.js';
import { RoomActivityService } from './room-activity.service.js';

@Controller('rooms')
export class RoomActivityController {
  constructor(
    private readonly auth: AuthService,
    private readonly activity: RoomActivityService,
  ) {}

  @Get(':id/activity')
  async list(
    @Param('id') id: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.activity.list(roomId(id), user.id, roomActivityPageInput(query));
  }
}
