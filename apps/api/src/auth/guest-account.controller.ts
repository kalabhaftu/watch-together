import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Patch, Post, Req, Res } from '@nestjs/common';
import { GuestAccountService } from './guest-account.service.js';
import { AuthService } from './auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from './session-http.js';
import { asObject, requiredString } from './request-validation.js';

@Controller('auth/guest')
export class GuestAccountController {
  constructor(
    private readonly accounts: GuestAccountService,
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

  @Patch()
  @HttpCode(HttpStatus.OK)
  async upgrade(
    @Body() value: unknown,
    @Req() request: SessionRequest & { ip: string },
  ) {
    assertAllowedBrowserOrigin(request);
    const body = asObject(value);
    if (
      Object.keys(body).length !== 2 ||
      !Object.hasOwn(body, 'email') ||
      !Object.hasOwn(body, 'password')
    ) {
      throw new BadRequestException('Provide an email address and password.');
    }
    const email = requiredString(body, 'email', 320);
    const password = requiredString(body, 'password', 1_024);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accounts.upgrade(sessionToken, email, password, request.ip || 'unknown');
  }
}
