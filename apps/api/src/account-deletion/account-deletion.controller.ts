import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  Req,
  Res,
} from '@nestjs/common';
import { readAccountDeletionRequest } from '../../../../packages/contracts/account-deletion.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';

type AccountDeletionRequest = SessionRequest & { ip: string };
type CookieResponse = { header(name: string, value: string): unknown };

function clientAddress(request: AccountDeletionRequest): string {
  // Fastify proxy trust is disabled; use its socket address, never a caller-supplied header.
  return request.ip || 'unknown';
}

@Controller('auth')
export class AccountDeletionController {
  constructor(
    private readonly auth: AuthService,
    private readonly deletion: AccountDeletionService,
  ) {}

  @Delete('account')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAccount(
    @Body() value: unknown,
    @Req() request: AccountDeletionRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const body = readAccountDeletionRequest(value);
    if (!body) throw new BadRequestException('Provide the current password and type DELETE to confirm.');

    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    if (!sessionToken) throw new UnauthorizedException('Authentication required.');
    const user = await this.auth.currentUser(sessionToken);
    await this.deletion.deleteAccount(user.id, sessionToken, body.currentPassword, clientAddress(request));
    response.header('set-cookie', this.auth.buildSessionCookie('', true));
  }
}
