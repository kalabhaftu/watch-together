import { BadRequestException, Body, Controller, Get, Header, Param, Patch, Req } from '@nestjs/common';
import { isRoomExtension, isRoomPromotion } from '../../../../packages/contracts/room-lifecycle.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomLifecycleService } from './room-lifecycle.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomLifecycleController {
  constructor(private readonly auth: AuthService, private readonly lifecycle: RoomLifecycleService) {}

  private async user(request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }

  @Get(':id/lifecycle')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    return this.lifecycle.get(roomId(id), (await this.user(request)).id);
  }

  @Patch(':id/lifecycle')
  @Header('Cache-Control', 'private, no-store')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const user = await this.user(request);
    if (isRoomPromotion(body)) return this.lifecycle.promote(roomId(id), user.id);
    if (isRoomExtension(body)) return this.lifecycle.extend(roomId(id), user.id);
    throw new BadRequestException('Confirm permanent creation or temporary room extension.');
  }
}
