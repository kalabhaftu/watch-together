import { BadRequestException, Body, Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { readEscalationNote, type ReportEscalationResult } from '../../../../packages/contracts/room-report-escalations.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { reportId } from './room-message-report-review-input.js';
import { RoomMessageReportEscalationService } from './room-message-report-escalation.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomMessageReportEscalationController {
  constructor(private readonly auth: AuthService, private readonly escalations: RoomMessageReportEscalationService) {}

  @Post(':id/message-reports/:reportId/escalate')
  @HttpCode(200)
  async escalate(@Param('id') id: string, @Param('reportId') requestedId: string, @Body() body: unknown,
    @Req() request: SessionRequest): Promise<ReportEscalationResult> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const note = readEscalationNote(body);
    if (!note) throw new BadRequestException('Provide a plain-text escalation note of at most 500 UTF-8 bytes.');
    return this.escalations.escalate(roomId(id), user.id, reportId(requestedId), note);
  }
}
