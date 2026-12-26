import { Controller, Get, Header, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminServiceHealthService } from './admin-service-health.service.js';

@Controller('admin/service-health')
export class AdminServiceHealthController {
  constructor(private readonly auth: AuthService, private readonly health: AdminServiceHealthService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.health.get(user.id);
  }
}
