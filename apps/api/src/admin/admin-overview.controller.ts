import { Controller, Get, Header, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminOverviewService } from './admin-overview.service.js';

@Controller('admin')
export class AdminOverviewController {
  constructor(private readonly auth: AuthService, private readonly overview: AdminOverviewService) {}

  @Get('overview')
  @Header('Cache-Control', 'private, no-store')
  async get(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.overview.get(user.id);
  }

  @Get('overview/v2')
  @Header('Cache-Control', 'private, no-store')
  async getV2(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.overview.getV2(user.id);
  }
}
