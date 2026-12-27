import { BadRequestException, Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import { readUpdateRoomJoinPermissionsRequest } from '../../../../packages/contracts/room-join-permissions.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomJoinPermissionsService } from './room-join-permissions.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomJoinPermissionsController {
  constructor(private readonly auth: AuthService, private readonly permissions: RoomJoinPermissionsService) {}

  @Get(':id/join-permissions')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.permissions.get(roomId(id), user.id);
  }

  @Put(':id/join-permissions')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const input = readUpdateRoomJoinPermissionsRequest(body);
    if (!input) throw new BadRequestException('Send exactly one boolean friendsOnly field.');
    return this.permissions.update(roomId(id), user.id, input.friendsOnly);
  }
}
