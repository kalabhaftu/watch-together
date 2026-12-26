import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { readAdminUserRevokeInput, readAdminUserSearch } from '../../../../packages/contracts/admin-users.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminUsersService } from './admin-users.service.js';

@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly auth: AuthService, private readonly users: AdminUsersService) {}

  private async actor(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async search(@Query('q') query: unknown, @Req() request: SessionRequest) {
    const actorId = await this.actor(request);
    const prefix = readAdminUserSearch(query);
    if (!prefix) throw new BadRequestException('Provide a username prefix of 3 to 24 lowercase letters, digits or underscores.');
    return this.users.search(actorId, prefix);
  }

  @Post(':userId/revoke-sessions')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async revoke(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    const actorId = await this.actor(request);
    const input = readAdminUserRevokeInput(body);
    if (!input) throw new BadRequestException('Provide a reason between 8 and 240 characters.');
    return this.users.revokeSessions(actorId, userId.toLowerCase(), input.reason);
  }
}
