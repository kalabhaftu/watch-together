import { BadRequestException, Controller, Get, Header, Query, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { readAdminAuditPosition } from './admin-audit-cursor.js';
import { AdminAuditService } from './admin-audit.service.js';

@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly auth: AuthService, private readonly audit: AdminAuditService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query() query: Record<string, unknown>, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    if (Object.keys(query).some(key => key !== 'cursor')) throw new BadRequestException('Invalid audit query.');
    return this.audit.list(user.id, readAdminAuditPosition(query.cursor));
  }
}
