import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { AccountEmailChangeService } from './account-email-change.service.js';
import { AuthService } from './auth.service.js';
import { asObject, requiredString } from './request-validation.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from './session-http.js';

type EmailChangeRequest = SessionRequest & { ip: string };

@Controller('auth/email-change')
export class AccountEmailChangeController {
  constructor(private readonly changes: AccountEmailChangeService, private readonly auth: AuthService) {}

  @Post('request')
  @HttpCode(HttpStatus.ACCEPTED)
  async request(@Body() value: unknown, @Req() request: EmailChangeRequest) {
    assertAllowedBrowserOrigin(request);
    const body = asObject(value);
    if (Object.keys(body).length !== 2 || !Object.hasOwn(body, 'email') || !Object.hasOwn(body, 'currentPassword')) {
      throw new BadRequestException('Provide a new email address and current password.');
    }
    const session = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    return this.changes.requestChange(
      session, requiredString(body, 'email', 320), requiredString(body, 'currentPassword', 1_024),
      request.ip || 'unknown',
    );
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  async confirm(@Body() value: unknown, @Req() request: EmailChangeRequest) {
    assertAllowedBrowserOrigin(request);
    const body = asObject(value);
    if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'token')) {
      throw new BadRequestException('Provide an email change token.');
    }
    return this.changes.confirmChange(requiredString(body, 'token', 128), request.ip || 'unknown');
  }
}
