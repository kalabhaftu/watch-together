import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Req,
} from '@nestjs/common';
import { accountSessionMutationInput } from './account-sessions.validation.js';
import { AccountSessionsService } from './account-sessions.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from './session-http.js';
import { AuthService } from './auth.service.js';

@Controller('auth/sessions')
export class AccountSessionsController {
  constructor(
    private readonly auth: AuthService,
    private readonly accountSessions: AccountSessionsService,
  ) {}

  @Get()
  async list(@Req() request: SessionRequest) {
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return this.accountSessions.list(sessionToken);
  }

  @Patch()
  @HttpCode(HttpStatus.NO_CONTENT)
  async mutate(@Body() value: unknown, @Req() request: SessionRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    await this.accountSessions.mutate(sessionToken, accountSessionMutationInput(value));
  }
}
