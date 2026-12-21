import { Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { AnonymousAccountService } from './anonymous-account.service.js';
import { AuthService } from './auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from './session-http.js';

@Controller('auth/anonymous')
export class AnonymousAccountController {
  constructor(
    private readonly accounts: AnonymousAccountService,
    private readonly auth: AuthService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async start(
    @Req() request: SessionRequest & { ip: string },
    @Res({ passthrough: true }) response: { header(name: string, value: string): unknown },
  ) {
    assertAllowedBrowserOrigin(request);
    const existingToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    const result = await this.accounts.start(existingToken, request.ip || 'unknown');
    if (result.sessionToken) response.header('set-cookie', this.auth.buildSessionCookie(result.sessionToken));
    return { user: result.user };
  }
}
