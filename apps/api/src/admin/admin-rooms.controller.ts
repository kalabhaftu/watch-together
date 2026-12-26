import { BadRequestException, Body, Controller, Get, Header, Param, ParseUUIDPipe, Put, Query, Req } from '@nestjs/common';
import { readAdminRoomSearch, readAdminRoomSuspensionInput } from '../../../../packages/contracts/admin-rooms.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminRoomsService } from './admin-rooms.service.js';

@Controller('admin/rooms')
export class AdminRoomsController {
  constructor(private readonly auth: AuthService, private readonly rooms: AdminRoomsService) {}

  private async actor(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query('q') query: unknown, @Req() request: SessionRequest) {
    const actorId = await this.actor(request);
    const search = readAdminRoomSearch(query);
    if (!search) throw new BadRequestException('Enter a room name prefix between 3 and 80 characters.');
    return this.rooms.list(actorId, search);
  }

  @Put(':roomId/suspension')
  @Header('Cache-Control', 'private, no-store')
  async suspend(@Param('roomId', new ParseUUIDPipe()) roomId: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const actorId = await this.actor(request);
    const input = readAdminRoomSuspensionInput(body);
    if (!input) throw new BadRequestException('Provide a suspension state and a reason between 8 and 240 characters.');
    return this.rooms.setSuspension(actorId, roomId.toLowerCase(), input);
  }
}
