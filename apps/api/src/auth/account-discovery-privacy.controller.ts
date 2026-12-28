import { BadRequestException, Body, Controller, Get, Header, Patch, Req } from '@nestjs/common';
import { isDiscoveryPrivacy } from '../../../../packages/contracts/discovery-privacy.js';
import { AccountDiscoveryPrivacyService } from './account-discovery-privacy.service.js';
import { AuthService } from './auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from './session-http.js';

@Controller('auth/discovery-privacy')
export class AccountDiscoveryPrivacyController {
  constructor(
    private readonly privacy: AccountDiscoveryPrivacyService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async read(@Req() request: SessionRequest) {
    return { discoveryPrivacy: await this.privacy.read(this.sessionToken(request)) };
  }

  @Patch()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async update(@Body() input: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    if (!isDiscoveryPrivacy(input)) throw new BadRequestException('Provide a valid discovery privacy setting.');
    return { discoveryPrivacy: await this.privacy.update(this.sessionToken(request), input) };
  }

  private sessionToken(request: SessionRequest) {
    return sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
  }
}
