import { Body, ConflictException, Controller, Delete, HttpCode, HttpStatus, Req, Res, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { AccountDeletionService } from './account-deletion.service.js';

@Controller('auth/guest')
export class GuestAccountClearController {
  constructor(
    private readonly auth: AuthService,
    private readonly deletion: AccountDeletionService,
  ) {}

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async clear(
    @Body() body: unknown,
    @Req() request: SessionRequest & { ip: string },
    @Res({ passthrough: true }) response: { header(name: string, value: string): unknown },
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const token = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    const viewer = await this.auth.currentUser(token);
    if (!token || !viewer.isGuest) throw new UnauthorizedException('Guest session required.');
    if (!body || typeof body !== 'object' || !('accountId' in body) || body.accountId !== viewer.id) {
      throw new ConflictException({
        code: 'ACCOUNT_CHANGED',
        message: 'Your active account changed. Reload settings and try again.',
      });
    }
    await this.deletion.clearGuestAccount(viewer.id, token, request.ip || 'unknown');
    response.header('set-cookie', this.auth.buildSessionCookie('', true));
  }
}
