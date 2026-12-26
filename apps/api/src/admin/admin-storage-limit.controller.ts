import { BadRequestException, Body, Controller, Get, Header, Put, Req } from '@nestjs/common';
import { readAdminStorageLimitUpdate } from '../../../../packages/contracts/admin-storage-limit.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AdminStorageLimitService } from './admin-storage-limit.service.js';

@Controller('admin/storage-limit')
export class AdminStorageLimitController {
  constructor(private readonly auth: AuthService, private readonly limits: AdminStorageLimitService) {}

  private async actor(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get(@Req() request: SessionRequest) {
    return this.limits.get(await this.actor(request));
  }

  @Put()
  @Header('Cache-Control', 'private, no-store')
  async update(@Body() body: unknown, @Req() request: SessionRequest) {
    const actor = await this.actor(request);
    const input = readAdminStorageLimitUpdate(body);
    if (!input) throw new BadRequestException('Invalid storage limit update.');
    return this.limits.update(actor, input);
  }
}
