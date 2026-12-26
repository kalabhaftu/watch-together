import { BadRequestException, Body, Controller, Get, Header, Param, Patch, Req } from '@nestjs/common';
import { readRoomTitleColorUpdate } from '../../../../packages/contracts/room-title-color.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomTitleColorService } from './room-title-color.service.js';

@Controller('rooms')
export class RoomTitleColorController {
  constructor(private readonly auth: AuthService, private readonly colors: RoomTitleColorService) {}

  private async userId(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get(':id/title-color')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    return this.colors.get(roomId(id), await this.userId(request));
  }

  @Patch(':id/title-color')
  @Header('Cache-Control', 'private, no-store')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const userId = await this.userId(request);
    const input = readRoomTitleColorUpdate(body);
    if (!input) throw new BadRequestException('Use a six-digit hex color or null.');
    return this.colors.update(roomId(id), userId, input.color);
  }
}
