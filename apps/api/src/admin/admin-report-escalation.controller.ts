import { BadRequestException, Body, Controller, Get, Header, Param, Patch, Query, Req } from '@nestjs/common';
import { readEscalationDecision } from '../../../../packages/contracts/room-report-escalations.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { reportId, reportReviewPageInput } from '../rooms/room-message-report-review-input.js';
import { AdminReportEscalationService } from './admin-report-escalation.service.js';

@Controller('admin/report-escalations')
export class AdminReportEscalationController {
  constructor(private readonly auth: AuthService, private readonly escalations: AdminReportEscalationService) {}

  private async userId(request: SessionRequest): Promise<string> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query() query: unknown, @Req() request: SessionRequest) {
    return this.escalations.list(await this.userId(request), reportReviewPageInput(query));
  }

  @Patch(':reportId')
  @Header('Cache-Control', 'private, no-store')
  async review(@Param('reportId') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const userId = await this.userId(request);
    const decision = readEscalationDecision(body);
    if (!decision) throw new BadRequestException('Choose a valid escalation decision.');
    return this.escalations.review(userId, reportId(id), decision);
  }
}
