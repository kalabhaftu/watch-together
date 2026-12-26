import { BadRequestException, Body, Controller, Get, Header, Param, Put, Req } from '@nestjs/common';
import { readRoomMediaPicksUpdate } from '../../../../packages/contracts/room-media-picks.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomMediaPicksService } from './room-media-picks.service.js';

@Controller('rooms')
export class RoomMediaPicksController {
  constructor(private readonly auth: AuthService, private readonly picks: RoomMediaPicksService) {}

  private async userId(request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    return (await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()))).id;
  }

  @Get(':id/media-picks')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    return this.picks.get(roomId(id), await this.userId(request));
  }

  @Put(':id/media-picks')
  @Header('Cache-Control', 'private, no-store')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const userId = await this.userId(request);
    const input = readRoomMediaPicksUpdate(body);
    if (!input) throw new BadRequestException('Provide up to 30 unique item IDs and a valid revision.');
    return this.picks.update(roomId(id), userId, input);
  }
}
