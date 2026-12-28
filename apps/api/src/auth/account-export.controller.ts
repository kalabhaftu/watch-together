import { Controller, Get, Header, Req } from '@nestjs/common';
import { AccountExportService } from './account-export.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from './session-http.js';
import { AuthService } from './auth.service.js';

@Controller('auth/export')
export class AccountExportController {
  constructor(
    private readonly auth: AuthService,
    private readonly accountExport: AccountExportService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v2.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return this.accountExport.create(sessionToken);
  }

  @Get('v3')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v3.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV3(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 3);
  }

  @Get('v4')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v4.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV4(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 4);
  }

  @Get('v5')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v5.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV5(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 5);
  }

  @Get('v6')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v6.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV6(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 6);
  }

  @Get('v10')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v10.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV10(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 10);
  }

  @Get('v9')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v9.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV9(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 9);
  }

  @Get('v8')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v8.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV8(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 8);
  }

  @Get('v7')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Disposition', 'attachment; filename="watch-account-export-v7.json"')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadV7(@Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.accountExport.create(sessionToken, 7);
  }
}
