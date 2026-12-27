import { BadRequestException, Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import { readUpdateRoomModeratorRequest } from '../../../../packages/contracts/room-moderators.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomModeratorsService } from './room-moderators.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomModeratorsController {
  constructor(private readonly auth: AuthService, private readonly moderators: RoomModeratorsService) {}

  @Get(':id/moderators')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.moderators.get(roomId(id), user.id);
  }

  @Put(':id/moderators/:userId')
  async update(@Param('id') id: string, @Param('userId') targetId: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const input = readUpdateRoomModeratorRequest(body);
    if (!input) throw new BadRequestException('Send exactly one boolean enabled field.');
    return this.moderators.update(roomId(id), user.id, roomId(targetId), input.enabled);
  }
}
