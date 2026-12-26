import { BadRequestException, Body, Controller, Get, Header, Param, Put, Req } from '@nestjs/common';
import { readAdminFeatureFlagUpdate, readAdminFeatureKey } from '../../../../packages/contracts/admin-feature-flags.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminFeatureFlagsService } from './admin-feature-flags.service.js';

@Controller('admin/feature-flags')
export class AdminFeatureFlagsController {
  constructor(private readonly auth: AuthService, private readonly flags: AdminFeatureFlagsService) {}

  private async actor(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() request: SessionRequest) {
    return this.flags.list(await this.actor(request));
  }

  @Put(':key')
  @Header('Cache-Control', 'private, no-store')
  async update(@Param('key') rawKey: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const actor = await this.actor(request);
    const key = readAdminFeatureKey(rawKey);
    const input = readAdminFeatureFlagUpdate(body);
    if (!key || !input) throw new BadRequestException('Invalid feature flag update.');
    return this.flags.update(actor, key, input);
  }
}
