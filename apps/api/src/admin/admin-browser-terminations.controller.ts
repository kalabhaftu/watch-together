import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { readAdminBrowserTerminationInput } from '../../../../packages/contracts/admin-shared-browser.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminBrowserTerminationsService } from './admin-browser-terminations.service.js';

@Controller('admin/shared-browser-sessions')
export class AdminBrowserTerminationsController {
  constructor(private readonly auth: AuthService, private readonly sessions: AdminBrowserTerminationsService) {}

  private async actor(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() request: SessionRequest) {
    return this.sessions.list(await this.actor(request));
  }

  @Post(':sessionId/terminate')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async terminate(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    const actorId = await this.actor(request);
    const input = readAdminBrowserTerminationInput(body);
    if (!input) throw new BadRequestException('Provide a reason between 8 and 240 characters.');
    return this.sessions.terminate(actorId, sessionId.toLowerCase(), input.reason);
  }
}
