import { BadRequestException, Body, Controller, Get, Header, Param, Patch, Req } from '@nestjs/common';
import { readRoomSlugUpdate } from '../../../../packages/contracts/room-slug.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomSlugsService } from './room-slugs.service.js';

@Controller()
export class RoomSlugsController {
  constructor(private readonly auth: AuthService, private readonly slugs: RoomSlugsService) {}

  private async userId(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get('rooms/:id/slug')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    return this.slugs.get(roomId(id), await this.userId(request));
  }

  @Patch('rooms/:id/slug')
  @Header('Cache-Control', 'private, no-store')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const userId = await this.userId(request);
    const input = readRoomSlugUpdate(body);
    if (!input) throw new BadRequestException('Use 3–48 ASCII letters, numbers, or hyphen-separated segments.');
    return this.slugs.update(roomId(id), userId, input.slug);
  }

  @Get('room-slugs/:slug')
  @Header('Cache-Control', 'private, no-store')
  async resolve(@Param('slug') slug: string, @Req() request: SessionRequest) {
    return this.slugs.resolve(slug, await this.userId(request));
  }
}
